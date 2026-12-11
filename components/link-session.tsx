"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Eye, Lightbulb, ListOrdered, Settings, Volume2, X } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t, tFill } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import {
  LINK_ROUND_SIZE,
  applyLinkFullAnswer,
  applyLinkHint,
  insertLinkTileAt,
  isLinkComplete,
  isLinkCorrect,
  isLinkEligibleCard,
  isUsableLinkClue,
  nextLinkSlotIndex,
  normalizeLinkAnswer,
  pickOrderRoundCandidates,
  type LinkPuzzle,
  type LinkRoundCandidate,
  type LinkTile,
} from "@/lib/link-puzzle";
import {
  readLinkStats,
  recordLinkRound,
  type LinkRoundResult,
  type LinkSentenceOutcome,
  type LinkStats,
} from "@/lib/link-stats";
import {
  readLinkSrsState,
  recordLinkSentenceResult,
  skipLinkSentence,
} from "@/lib/link-seen";
import {
  ensureLinkSentenceClue,
  readCachedLinkClueMap,
} from "@/lib/link-clue-cache";
import { prefetchSpeech, prefetchSpeechQueue, speakText, unlockSpeech } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";

const WRONG_MS = 420;
const HINTS_PER_SENTENCE = 1;
/** Genre standard (Connections / language drills): 3 misses → reveal answer & move on. */
const MAX_WRONGS_PER_SENTENCE = 3;

const UI = {
  bg: "#F5F7FA",
  surface: "#FFFFFF",
  ink: "#1E293B",
  muted: "#64748B",
  accent: "#7C3AED",
  accentSoft: "#F5F3FF",
  accentBorder: "#A78BFA",
  railBg: "#F1F5F9",
  slotBorder: "rgba(15, 23, 42, 0.08)",
  tileShadow: "0 4px 14px rgba(15, 23, 42, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04)",
};

type RoundItem = {
  card: PracticeCard;
  puzzle: LinkPuzzle;
};

type HistoryEntry = {
  item: RoundItem;
  success: boolean;
  outcome: LinkSentenceOutcome;
  wrongs: number;
  hintsUsed: number;
};

type LangOpts = { nativeLanguage?: string | null; targetLanguage?: string | null };

async function loadRoundClues(
  candidates: LinkRoundCandidate[],
  native: string,
  study: string,
): Promise<RoundItem[]> {
  const ready: RoundItem[] = [];
  const missing: RoundItem[] = [];
  const cachedClues = readCachedLinkClueMap(native);
  for (const { card, puzzle } of candidates) {
    let clue = (puzzle.clue || "").trim();
    if (!isUsableLinkClue(clue)) {
      clue = cachedClues.get(normalizeLinkAnswer(puzzle.displaySentence)) || "";
    }
    if (isUsableLinkClue(clue)) {
      ready.push({ card, puzzle: { ...puzzle, clue } });
      if (ready.length === LINK_ROUND_SIZE) return ready;
    } else if (missing.length < LINK_ROUND_SIZE * 2) {
      missing.push({ card, puzzle });
    }
  }

  // Translate a bounded batch when there aren't enough cached clues.
  const stillNeed = LINK_ROUND_SIZE - ready.length;
  const toFetch = missing.slice(0, stillNeed * 2);
  const fetched = await new Promise<RoundItem[]>((resolve) => {
    if (!toFetch.length) {
      resolve([]);
      return;
    }

    const results: Array<RoundItem | null | undefined> = Array(toFetch.length);
    const ordered: RoundItem[] = [];
    let nextIndex = 0;
    let active = 0;
    let completed = 0;
    let contiguous = 0;
    let finished = false;

    const finish = (items: RoundItem[]) => {
      if (finished) return;
      finished = true;
      resolve(items);
    };

    const pump = () => {
      if (finished) return;
      while (active < toFetch.length && nextIndex < toFetch.length) {
        const index = nextIndex++;
        const { card, puzzle } = toFetch[index];
        active += 1;
        void ensureLinkSentenceClue(puzzle.displaySentence, study, native)
          .then((clue) => {
            if (!isUsableLinkClue(clue)) return null;
            return { card, puzzle: { ...puzzle, clue } } satisfies RoundItem;
          })
          .catch(() => null)
          .then((item) => {
            active -= 1;
            completed += 1;
            results[index] = item;
            while (contiguous < results.length && results[contiguous] !== undefined) {
              const next = results[contiguous++];
              if (next) ordered.push(next);
            }

            if (ordered.length >= stillNeed) {
              finish(ordered.slice(0, stillNeed));
              return;
            }
            if (completed === toFetch.length) {
              finish(ordered);
              return;
            }
            pump();
          });
      }
    };

    pump();
  });

  return [...ready, ...fetched].slice(0, LINK_ROUND_SIZE);
}

async function buildRoundReady(cards: PracticeCard[], lang: LangOpts): Promise<RoundItem[]> {
  const native = lang.nativeLanguage || "tr";
  const study = lang.targetLanguage || "en";
  const candidates = pickOrderRoundCandidates(cards, cards.length, lang, readLinkSrsState());
  for (const availability of ["scheduled", "extra", "skipped"] as const) {
    const items = await loadRoundClues(
      candidates.filter((item) => item.availability === availability), native, study,
    );
    if (items.length) return items;
  }
  return [];
}

function emptyPlacements(count: number) {
  return Array.from({ length: count }, () => null as LinkTile | null);
}

/* ——— SFX ——— */
let sharedCtx: AudioContext | null = null;
let masterOut: GainNode | null = null;

function audioCtx() {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
    masterOut = sharedCtx.createGain();
    masterOut.gain.value = 0.95;
    masterOut.connect(sharedCtx.destination);
  }
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function dest() {
  const ctx = audioCtx();
  return ctx && masterOut ? masterOut : null;
}

function tone(
  freq: number,
  start: number,
  dur: number,
  gain = 0.06,
  type: OscillatorType = "sine",
) {
  const ctx = audioCtx();
  const out = dest();
  if (!ctx || !out) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function playSelect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  tone(680, t0, 0.05, 0.034, "sine");
  tone(920, t0 + 0.03, 0.06, 0.022, "triangle");
}

function playCorrect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  tone(523.25, t0, 0.1, 0.055, "triangle");
  tone(659.25, t0 + 0.05, 0.12, 0.06, "sine");
  tone(783.99, t0 + 0.1, 0.14, 0.055, "sine");
}

function playWrong() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  tone(210, t0, 0.12, 0.045, "triangle");
  tone(170, t0 + 0.06, 0.14, 0.038, "sine");
}

function playWin() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  [523.25, 659.25, 783.99, 987.77, 1174.7].forEach((freq, i) => {
    tone(freq, t0 + i * 0.06, 0.14 + i * 0.01, 0.05 - i * 0.004, i % 2 ? "sine" : "triangle");
  });
}

export function LinkSession({ cards }: { cards: PracticeCard[] }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const langOpts = useMemo(
    () => ({ nativeLanguage, targetLanguage }),
    [nativeLanguage, targetLanguage],
  );
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const winPlayed = useRef(false);
  const roundStartedAt = useRef(Date.now());
  const hintsUsedRef = useRef(0);
  const recordedRef = useRef(false);
  // Empty on SSR + first client paint — build from localStorage only after mount (avoids hydration mismatch).
  const [booting, setBooting] = useState(true);
  const [round, setRound] = useState<RoundItem[]>([]);
  const [index, setIndex] = useState(0);
  const [placements, setPlacements] = useState<(LinkTile | null)[]>(() => emptyPlacements(0));
  /** Fixed home slots — null = chip lifted to the sentence; layout does not reflow. */
  const [bank, setBank] = useState<(LinkTile | null)[]>([]);
  const [hintsLeft, setHintsLeft] = useState(HINTS_PER_SENTENCE);
  const [wrongs, setWrongs] = useState(0);
  const [status, setStatus] = useState<"play" | "reveal" | "wrong" | "shown">("play");
  const [locked, setLocked] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [shake, setShake] = useState(false);
  const [revealSuccess, setRevealSuccess] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [reviewEntry, setReviewEntry] = useState<HistoryEntry | null>(null);
  const [roundResult, setRoundResult] = useState<LinkRoundResult | null>(null);
  const [linkStats, setLinkStats] = useState<LinkStats | null>(null);
  const revealOutcomeRef = useRef(true);
  const [drag, setDrag] = useState<{
    tile: LinkTile;
    origin: { kind: "bank" } | { kind: "slot"; index: number };
    x: number;
    y: number;
    grabX: number;
    grabY: number;
    moved: boolean;
  } | null>(null);
  const [dropHover, setDropHover] = useState<number | null>(null);
  const slotRefs = useRef<(HTMLElement | null)[]>([]);
  const bankDropRef = useRef<HTMLDivElement | null>(null);
  const dragLiveRef = useRef<typeof drag>(null);
  const suppressClickRef = useRef(false);
  /** Prefetched next round (built while results screen is up). */
  const nextRoundRef = useRef<RoundItem[] | null>(null);
  const nextRoundPromiseRef = useRef<Promise<RoundItem[]> | null>(null);
  const [roundBusy, setRoundBusy] = useState(false);

  const total = round.length;
  const current = round[index];
  const done = finished;
  const speechLang = appLangToSpeechLang(targetLanguage);
  const progressed = finished ? total : index;
  /** 1-based current sentence (1/6 on first item — not completed count). */
  const currentNo = total ? (done ? total : Math.min(total, index + 1)) : 0;
  const progress = total ? Math.min(1, progressed / total) : 0;
  const revealing = status === "reveal";
  const triesLeft = Math.max(0, MAX_WRONGS_PER_SENTENCE - wrongs);

  function loadItem(item: RoundItem | undefined) {
    if (!item) return;
    setPlacements(emptyPlacements(item.puzzle.tokens.length));
    setBank(item.puzzle.tiles);
    setHintsLeft(HINTS_PER_SENTENCE);
    setWrongs(0);
    setStatus("play");
    setLocked(false);
    setShake(false);
    // Warm full sentence + each bank word so place-taps speak instantly.
    void prefetchSpeech(item.puzzle.displaySentence, { lang: speechLang });
    const tileWords = item.puzzle.tiles.map((tile) => tile.text).filter(Boolean);
    if (tileWords.length) void prefetchSpeechQueue(tileWords, { lang: speechLang });
  }

  function applyRound(items: RoundItem[]) {
    winPlayed.current = false;
    recordedRef.current = false;
    hintsUsedRef.current = 0;
    roundStartedAt.current = Date.now();
    setRoundResult(null);
    setRound(items);
    setIndex(0);
    setSolvedCount(0);
    setFailedCount(0);
    setFinished(false);
    setHistory([]);
    setReviewEntry(null);
    if (items[0]) loadItem(items[0]);
    else {
      setPlacements(emptyPlacements(0));
      setBank([]);
      setHintsLeft(HINTS_PER_SENTENCE);
      setWrongs(0);
      setStatus("play");
      setLocked(false);
      setShake(false);
    }
    const firstTiles = (items[0]?.puzzle.tiles || []).map((tile) => tile.text).filter(Boolean);
    if (firstTiles.length) void prefetchSpeechQueue(firstTiles, { lang: speechLang });
    const texts = items.map((r) => r.puzzle.displaySentence).filter(Boolean);
    if (texts[0]) void prefetchSpeech(texts[0], { lang: speechLang });
    if (texts.length > 1) void prefetchSpeechQueue(texts.slice(1), { lang: speechLang });
    const laterTiles = items
      .slice(1)
      .flatMap((r) => r.puzzle.tiles.map((tile) => tile.text))
      .filter(Boolean);
    if (laterTiles.length) void prefetchSpeechQueue(laterTiles, { lang: speechLang });
  }

  function warmRoundSpeech(items: RoundItem[]) {
    const first = items[0];
    if (!first) return;
    void prefetchSpeech(first.puzzle.displaySentence, { lang: speechLang });
    const tiles = first.puzzle.tiles.map((tile) => tile.text).filter(Boolean);
    if (tiles.length) void prefetchSpeechQueue(tiles, { lang: speechLang });
  }

  function startPrefetchNextRound() {
    setRoundBusy(false);
    const promise = buildRoundReady(cardsRef.current, langOpts);
    nextRoundPromiseRef.current = promise;
    nextRoundRef.current = null;
    void promise.then((items) => {
      if (nextRoundPromiseRef.current !== promise) return;
      nextRoundRef.current = items;
      warmRoundSpeech(items);
    });
  }

  const bootLanguage = useRef(langOpts);
  // Client-only: wait until every round item has a usable native clue, then paint.
  useEffect(() => {
    const languageChanged = bootLanguage.current !== langOpts;
    bootLanguage.current = langOpts;
    if (!languageChanged && round.length > 0) {
      const allowed = new Set(cards.map((card) => card.id));
      const stillAllowed = round.every((item) => allowed.has(item.card.id));
      if (stillAllowed) return;
    }
    let cancelled = false;
    setBooting(true);
    setLinkStats(readLinkStats());
    void (async () => {
      const items = await buildRoundReady(cardsRef.current, langOpts);
      if (cancelled) return;
      applyRound(items);
      setBooting(false);
    })();
    return () => {
      cancelled = true;
    };
    // Preserve a round already in play; refresh an empty pool when cards arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langOpts, cards]);

  useEffect(() => {
    nextRoundPromiseRef.current = null;
    nextRoundRef.current = null;
    setRoundBusy(false);
  }, [cards, langOpts]);

  // Results screen: build + TTS-warm the next round so Play again is instant.
  useEffect(() => {
    if (!done) return;
    startPrefetchNextRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, langOpts, cards]);

  function finishSentence(success: boolean, skipped = false) {
    if (current && skipped) {
      skipLinkSentence(normalizeLinkAnswer(current.puzzle.displaySentence));
      nextRoundRef.current = null;
      nextRoundPromiseRef.current = null;
    }
    if (current && !skipped) {
      const hintsThis = Math.max(0, HINTS_PER_SENTENCE - hintsLeft);
      const outcome: LinkSentenceOutcome = !success
        ? "revealed"
        : wrongs === 0 && hintsThis === 0
          ? "clean"
          : "assisted";
      // Same Leitner ladder as flashcards — correct delays return; miss comes back soon.
      const norm = normalizeLinkAnswer(current.puzzle.displaySentence || "");

      recordLinkSentenceResult(norm, outcome === "clean");
      setHistory((prev) => [
        ...prev,
        { item: current, success, outcome, wrongs, hintsUsed: hintsThis },
      ]);
    }
    const nextSolved = success ? solvedCount + 1 : solvedCount;
    const nextFailed = success || skipped ? failedCount : failedCount + 1;
    if (success) setSolvedCount(nextSolved);
    else if (!skipped) setFailedCount(nextFailed);
    if (index + 1 >= total) {
      setFinished(true);
      setLocked(false);
      setStatus("play");
      return;
    }
    const nextIndex = index + 1;
    setIndex(nextIndex);
    loadItem(round[nextIndex]);
  }

  function startReveal(success: boolean) {
    if (!current) return;
    revealOutcomeRef.current = success;
    setRevealSuccess(success);
    unlockSpeech();
    speakText(current.puzzle.displaySentence, { lang: speechLang, force: true });
    setLocked(true);
    setShake(false);
    setStatus("reveal");
    setBank([]);
    const upcoming = round[index + 1]?.puzzle.displaySentence;
    if (upcoming) void prefetchSpeech(upcoming, { lang: speechLang });
  }

  /** Fill slots with the solution — stay on the board; do not jump to spoken full-sentence reveal. */
  function showAnswerOnBoard(force = false) {
    if (!current) return;
    if (!force && (locked || (status !== "play" && status !== "wrong"))) return;
    const result = applyLinkFullAnswer(current.puzzle.tokens, placements, bank);
    playSelect();
    setPlacements(result.placements);
    setBank(result.bank);
    setShake(false);
    setLocked(true);
    setStatus("shown");
    revealOutcomeRef.current = false;
    setRevealSuccess(false);
  }

  /** After Show answer on the board → same spoken reveal as a correct solve, then Next advances. */
  function continueAfterShownAnswer() {
    if (!current) return;
    startReveal(false);
  }

  function listenAgain(text: string) {
    unlockSpeech();
    speakText(text, { lang: speechLang, force: true });
  }

  useEffect(() => {
    if (done && total > 0 && !winPlayed.current) {
      winPlayed.current = true;
      playWin();
    }
    if (done && total > 0 && !recordedRef.current) {
      recordedRef.current = true;
      const result = recordLinkRound({
        outcomes: history.map((entry) => entry.outcome),
        wrongsPerSentence: history.map((entry) => entry.wrongs),
        hintsPerSentence: history.map((entry) => entry.hintsUsed),
        solved: solvedCount,
        total: history.length,
        hintsUsed: hintsUsedRef.current,
        durationMs: Date.now() - roundStartedAt.current,
      });
      setRoundResult(result);
      setLinkStats(readLinkStats());
    }
  }, [done, total, solvedCount, history]);

  function restart() {
    if (roundBusy) return;

    const go = (items: RoundItem[]) => {
      nextRoundRef.current = null;
      nextRoundPromiseRef.current = null;
      setRoundBusy(false);
      applyRound(items);
    };

    const cached = nextRoundRef.current;
    if (cached?.length) {
      go(cached);
      return;
    }

    // Keep current screen (no full-page spinner) — swap the instant the round is ready.
    setRoundBusy(true);
    const pending = nextRoundRef.current === null && nextRoundPromiseRef.current
      ? nextRoundPromiseRef.current
      : buildRoundReady(cardsRef.current, langOpts);
    nextRoundPromiseRef.current = pending;
    void pending.then((items) => {
      if (nextRoundPromiseRef.current === pending) go(items);
    });
  }

  type DragOrigin = { kind: "bank" } | { kind: "slot"; index: number };

  function bankHomes() {
    return current?.puzzle.tiles || [];
  }

  function liftFromBank(nextBank: (LinkTile | null)[], tile: LinkTile) {
    return nextBank.map((t) => (t?.id === tile.id ? null : t));
  }

  function seatInBank(nextBank: (LinkTile | null)[], tile: LinkTile) {
    const homes = bankHomes();
    const home = homes.findIndex((t) => t.id === tile.id);
    const seated = [...nextBank];
    if (home >= 0) {
      seated[home] = tile;
      return seated;
    }
    const empty = seated.findIndex((t) => t == null);
    if (empty >= 0) seated[empty] = tile;
    return seated;
  }

  function commitPlacements(nextPlacements: (LinkTile | null)[], nextBank: (LinkTile | null)[]) {
    setPlacements(nextPlacements);
    setBank(nextBank);
    setStatus("play");
    if (current && isLinkComplete(nextPlacements, current.puzzle.tokens.length)) {
      checkAnswer(nextPlacements);
    }
  }

  function speakPlacedWord(text: string) {
    const value = (text || "").trim();
    if (!value) return;
    // Warm cache first (no-op if already fetched), then speak — cuts Edge round-trip on tap.
    void prefetchSpeech(value, { lang: speechLang });
    unlockSpeech();
    speakText(value, { lang: speechLang, force: true });
  }

  function placeTile(tile: LinkTile) {
    if (locked || status !== "play" || !current) return;
    const slot = nextLinkSlotIndex(placements);
    if (slot < 0) return;
    // Speak immediately — no select beep (tts is the feedback).
    speakPlacedWord(tile.text);
    const nextPlacements = [...placements];
    nextPlacements[slot] = tile;
    commitPlacements(nextPlacements, liftFromBank(bank, tile));
  }

  function placeIntoSlot(slotIndex: number, tile: LinkTile, origin: DragOrigin) {
    if (locked || status !== "play" || !current) return;
    if (slotIndex < 0 || slotIndex >= placements.length) return;
    if (origin.kind === "slot" && origin.index === slotIndex) return;

    speakPlacedWord(tile.text);
    // Insert + shift right so mid-rail drops don't require manual reshuffle.
    const fromSlot = origin.kind === "slot" ? origin.index : null;
    const { placements: nextPlacements, overflow } = insertLinkTileAt(
      placements,
      tile,
      slotIndex,
      fromSlot,
    );
    let nextBank = origin.kind === "bank" ? liftFromBank(bank, tile) : [...bank];
    if (overflow) nextBank = seatInBank(nextBank, overflow);
    commitPlacements(nextPlacements, nextBank);
  }

  function returnToBank(tile: LinkTile, origin: DragOrigin) {
    if (locked || status !== "play") return;
    if (origin.kind === "bank") return;
    playSelect();
    const nextPlacements = [...placements];
    nextPlacements[origin.index] = null;
    // Back to the same bank home — never reshuffle mid-sentence.
    commitPlacements(nextPlacements, seatInBank(bank, tile));
  }

  function clearSlot(slotIndex: number) {
    if (locked || status !== "play") return;
    const tile = placements[slotIndex];
    if (!tile) return;
    returnToBank(tile, { kind: "slot", index: slotIndex });
  }

  function hitTestSlot(clientX: number, clientY: number): number | null {
    for (let i = 0; i < slotRefs.current.length; i += 1) {
      const el = slotRefs.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return i;
      }
    }
    return null;
  }

  function hitTestBank(clientX: number, clientY: number) {
    const el = bankDropRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  function beginDrag(event: ReactPointerEvent, tile: LinkTile, origin: DragOrigin) {
    if (locked || status !== "play") return;
    // Start warming TTS on pointer-down so place-tap feels instant.
    if (origin.kind === "bank" && tile.text) {
      void prefetchSpeech(tile.text, { lang: speechLang });
    }
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    const next = {
      tile,
      origin,
      x: event.clientX,
      y: event.clientY,
      grabX: event.clientX,
      grabY: event.clientY,
      moved: false,
    };
    dragLiveRef.current = next;
    setDrag(next);
    setDropHover(null);
  }

  function moveDrag(event: ReactPointerEvent) {
    const currentDrag = dragLiveRef.current;
    if (!currentDrag) return;
    const dx = event.clientX - currentDrag.grabX;
    const dy = event.clientY - currentDrag.grabY;
    const moved = currentDrag.moved || Math.hypot(dx, dy) > 8;
    const next = {
      ...currentDrag,
      x: event.clientX,
      y: event.clientY,
      moved,
    };
    dragLiveRef.current = next;
    setDrag(next);
    if (moved) setDropHover(hitTestSlot(event.clientX, event.clientY));
  }

  function endDrag(event: ReactPointerEvent) {
    const currentDrag = dragLiveRef.current;
    dragLiveRef.current = null;
    setDrag(null);
    setDropHover(null);
    if (!currentDrag) return;

    if (!currentDrag.moved) {
      // Tap: bank → next empty slot; filled slot → return to bank.
      if (currentDrag.origin.kind === "bank") placeTile(currentDrag.tile);
      else clearSlot(currentDrag.origin.index);
      return;
    }

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const slot = hitTestSlot(event.clientX, event.clientY);
    if (slot != null) {
      placeIntoSlot(slot, currentDrag.tile, currentDrag.origin);
      return;
    }
    if (hitTestBank(event.clientX, event.clientY) && currentDrag.origin.kind === "slot") {
      returnToBank(currentDrag.tile, currentDrag.origin);
    }
  }

  function checkAnswer(nextPlacements = placements) {
    if (!current || locked) return;
    const ok = isLinkCorrect(nextPlacements, current.puzzle.answerNorm);
    setLocked(true);
    if (ok) {
      playCorrect();
      startReveal(true);
      return;
    }
    const nextWrongs = wrongs + 1;
    setWrongs(nextWrongs);
    playWrong();
    setStatus("wrong");
    setShake(true);
    if (nextWrongs >= MAX_WRONGS_PER_SENTENCE) {
      window.setTimeout(() => {
        showAnswerOnBoard(true);
      }, WRONG_MS);
      return;
    }
    window.setTimeout(() => {
      // Restore original bank layout — chips go home; spatial memory stays intact.
      setPlacements(emptyPlacements(current.puzzle.tokens.length));
      setBank([...current.puzzle.tiles]);
      setStatus("play");
      setLocked(false);
      setShake(false);
    }, WRONG_MS);
  }

  function useHint() {
    if (!current || locked || status !== "play" || hintsLeft <= 0) return;
    const result = applyLinkHint(current.puzzle.tokens, placements, bank);
    if (!result.applied) return;
    playSelect();
    hintsUsedRef.current += 1;
    setHintsLeft((h) => h - 1);
    setPlacements(result.placements);
    setBank(result.bank);
    if (isLinkComplete(result.placements, current.puzzle.tokens.length)) {
      checkAnswer(result.placements);
    }
  }

  if (booting) {
    return (
      <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-w-md items-center justify-center px-4">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#EDE9FE]" aria-hidden />
      </div>
    );
  }

  if (!total) {
    const hasExamples = cards.some((card) => isLinkEligibleCard(card, langOpts));
    return (
      <div className="space-y-5 text-center">
        <Link href="/games" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "games")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">ORDER</h1>
          <p className="mt-3 text-sm text-muted">
            {hasExamples
              ? t(language, "linkCluesUnavailable")
              : t(language, "linkNeedExamples")}
          </p>
          {hasExamples ? (
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={restart}
                disabled={roundBusy}
                className="duo-btn disabled:opacity-60"
              >
                {t(language, "playAgain")}
              </button>
              <Link href="/games" className="text-sm font-medium text-muted">
                {t(language, "games")}
              </Link>
            </div>
          ) : (
            <Link href="/cards/new" className="duo-btn mt-6">
              {t(language, "addWordCta")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative mx-auto flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] max-w-md flex-col overflow-hidden"
      style={{ background: UI.bg }}
    >
      {revealing ? (
        <div
          className="link-reveal-wash pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 45% at 50% 40%, rgba(124, 58, 237, 0.12), transparent 68%)",
          }}
          aria-hidden
        />
      ) : null}

      <header className="relative z-[1] -mx-3 mb-1.5 flex shrink-0 items-center justify-between bg-white px-3 py-2.5 shadow-sm">
        <Link href="/games" aria-label={t(language, "back")} className="text-[#555]">
          <ArrowLeft size={22} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
            <ListOrdered size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">ORDER</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      {drag?.moved ? (
        <div
          className="pointer-events-none fixed z-[80] -translate-x-1/2 -translate-y-1/2 rounded-[14px] border border-violet-300 bg-white px-3.5 py-2.5 text-[15px] font-bold text-[#4C1D95] shadow-[0_12px_28px_rgba(91,33,182,0.28)]"
          style={{ left: drag.x, top: drag.y }}
          aria-hidden
        >
          {drag.tile.text}
        </div>
      ) : null}

      <div className="relative z-[1] mb-2 flex shrink-0 items-center justify-between gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between text-[12px] text-muted">
            <span>
              {t(language, "link")} · {currentNo}/{total}
            </span>
            <button
              type="button"
              onClick={restart}
              className="font-medium text-accent disabled:opacity-50"
              disabled={revealing || roundBusy}
            >
              {t(language, "newRound")}
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full transition-[width] duration-300 ease-out"
              style={{
                width: `${progress * 100}%`,
                background: "linear-gradient(90deg, #A78BFA, #7C3AED)",
              }}
            />
          </div>
        </div>
      </div>

      {done ? (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-hidden px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center">
          <div className="mx-auto flex min-h-0 w-full max-w-sm flex-1 flex-col rounded-[20px] bg-white px-5 py-5 shadow-[0_10px_40px_rgba(15,23,42,0.08)]">
            <div className="shrink-0">
              <p className="text-[20px] font-bold text-[#333]">{t(language, "linkAllDone")}</p>
              <p className="mt-1 text-[14px] font-semibold text-[#6D28D9]">
                {roundResult?.mastery === "strong"
                  ? t(language, "linkMasteryStrong")
                  : roundResult?.mastery === "solid"
                    ? t(language, "linkMasterySolid")
                    : t(language, "linkMasteryBuilding")}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-left text-[13px]">
                <div className="rounded-[14px] bg-[#F5F3FF] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "linkAccuracy")}</p>
                  <p className="mt-0.5 text-[18px] font-bold text-[#5B21B6]">
                    {roundResult?.accuracyPct ?? 0}%
                  </p>
                </div>
                <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "linkQuality")}</p>
                  <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{roundResult?.score ?? 0}</p>
                </div>
                <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "linkCleanSolves")}</p>
                  <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">
                    {roundResult?.clean ?? 0}/{roundResult?.total ?? total}
                  </p>
                </div>
                <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "linkBestAccuracy")}</p>
                  <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">
                    {Math.max(linkStats?.bestAccuracyPct ?? 0, roundResult?.accuracyPct ?? 0)}%
                  </p>
                </div>
              </div>
            </div>
            {history.length > 0 ? (
              <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                  {t(language, "linkRecent")}
                </p>
                {history.map((entry, i) => (
                  <button
                    key={`done-${entry.item.card.id}-${i}`}
                    type="button"
                    onClick={() => setReviewEntry(entry)}
                    className="flex w-full items-start gap-2 rounded-[12px] bg-[#F8FAFC] px-3 py-2 text-left transition active:scale-[.99]"
                  >
                    <span
                      className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                        entry.outcome === "clean"
                          ? "bg-[#22C55E]"
                          : entry.outcome === "assisted"
                            ? "bg-[#F59E0B]"
                            : "bg-[#A78BFA]"
                      }`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium leading-snug text-[#334155]">
                        {entry.item.puzzle.displaySentence}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#94A3B8]">
                        {entry.outcome === "clean"
                          ? t(language, "linkOutcomeClean")
                          : entry.outcome === "assisted"
                            ? t(language, "linkOutcomeAssisted")
                            : t(language, "linkOutcomeRevealed")}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-accent">
                      {t(language, "linkReview")}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="min-h-0 flex-1" />
            )}
            <div className="mt-3 shrink-0 pb-1">
              <button
                type="button"
                onClick={restart}
                disabled={roundBusy}
                className="duo-btn mx-auto w-48 disabled:opacity-60"
              >
                {t(language, "playAgain")}
              </button>
              <Link href="/games" className="mt-3 block text-sm font-medium text-muted">
                {t(language, "games")}
              </Link>
            </div>
          </div>
        </div>
      ) : revealing && current ? (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center">
          {/* Sentence only — wait for Next; never auto-advance. */}
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center pt-6">
            <div className="translate-y-4">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                {revealSuccess ? t(language, "linkNailed") : t(language, "linkRevealed")}
              </p>
              <p className="link-reveal-sentence mt-4 max-w-[22rem] text-[26px] font-bold leading-snug text-[#5B21B6]">
                {current.puzzle.displaySentence}
              </p>
            </div>
          </div>
          <div className="mx-auto flex w-full max-w-sm shrink-0 flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => listenAgain(current.puzzle.displaySentence)}
              className="flex h-12 items-center justify-center gap-2 rounded-[16px] border border-[#EDE9FE] bg-white text-[14px] font-semibold text-[#5B21B6] shadow-sm transition active:scale-[.99]"
            >
              <Volume2 size={16} className="text-[#7C3AED]" />
              {t(language, "linkListenAgain")}
            </button>
            <button
              type="button"
              onClick={() => finishSentence(revealOutcomeRef.current)}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-[16px] font-bold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition active:scale-[.98]"
            >
              {t(language, "linkContinue")}
              <ChevronRight size={20} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {history.length > 0 ? (
            <div className="mb-2">
              <p className="mb-1 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                {t(language, "linkRecent")}
              </p>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {history.map((entry, i) => (
                  <button
                    key={`hist-${entry.item.card.id}-${i}`}
                    type="button"
                    onClick={() => setReviewEntry(entry)}
                    className="max-w-[9.5rem] shrink-0 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-left text-[11px] font-semibold leading-tight text-[#475569] shadow-sm transition active:scale-[.98]"
                  >
                    <span
                      className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${entry.success ? "bg-[#22C55E]" : "bg-[#A78BFA]"}`}
                      aria-hidden
                    />
                    <span className="line-clamp-1 align-middle">
                      {entry.item.puzzle.displaySentence}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {current?.puzzle.clue?.trim() ? (
            <div className="mb-3 rounded-[16px] bg-white px-4 py-3.5 shadow-soft">
              <p className="text-[17px] font-semibold leading-snug text-[#1E293B]">
                {current.puzzle.clue.trim()}
              </p>
            </div>
          ) : null}

          <div className="sticky top-0 z-10 mb-3 flex shrink-0 gap-2 rounded-[14px] bg-[#F5F7FA] py-2">
            <button type="button" onClick={() => showAnswerOnBoard()} disabled={locked || (status !== "play" && status !== "wrong")}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[12px] border border-[#DDD6FE] bg-white px-2 text-sm font-semibold text-[#6D28D9] disabled:opacity-40">
              <Eye size={16} />{t(language, "linkShowAnswer")}
            </button>
            <button type="button" onClick={() => finishSentence(false, true)} disabled={roundBusy || (locked && status !== "shown")}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-white px-2 text-sm font-semibold text-[#475569] disabled:opacity-40">
              {t(language, "linkSkip")}<ChevronRight size={16} />
            </button>
          </div>

          <div
            className={[
              "mb-4 rounded-[18px] px-3 py-4 transition-colors",
              shake ? "link-rail-shake" : "",
              status === "shown" ? "bg-white shadow-soft ring-1 ring-[#DDD6FE]" : "",
            ].join(" ")}
            style={{ background: status === "shown" ? UI.surface : UI.railBg }}
          >
            <div className="flex flex-wrap justify-center gap-2">
              {placements.map((tile, i) => {
                const draggingThis =
                  drag?.moved && drag.origin.kind === "slot" && drag.origin.index === i;
                const hovered = dropHover === i;
                const shown = status === "shown";
                return (
                  <button
                    key={`slot-${i}`}
                    type="button"
                    ref={(el) => {
                      slotRefs.current[i] = el;
                    }}
                    onPointerDown={(event) => {
                      if (!tile || locked || status !== "play") return;
                      beginDrag(event, tile, { kind: "slot", index: i });
                    }}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClick={() => {
                      if (suppressClickRef.current || shown) return;
                      if (tile) clearSlot(i);
                    }}
                    disabled={locked || status !== "play"}
                    className={[
                      "link-slot min-h-[44px] min-w-[52px] touch-none rounded-[12px] border px-2.5 text-[15px] font-semibold transition",
                      shown
                        ? "border-[#A78BFA] bg-[#F5F3FF] text-[#5B21B6] shadow-sm"
                        : tile && !draggingThis
                          ? "border-violet-300 bg-white text-[#4C1D95] shadow-sm"
                          : "border-dashed border-[#CBD5E1] bg-white/60 text-[#94A3B8]",
                      hovered ? "ring-2 ring-[#7C3AED] ring-offset-1" : "",
                      draggingThis ? "opacity-30" : "",
                    ].join(" ")}
                    aria-label={tile?.text || t(language, "linkEmptySlot")}
                  >
                    {draggingThis ? "·" : tile?.text || "·"}
                  </button>
                );
              })}
            </div>
            {status === "wrong" && (
              <p className="mt-3 text-center text-[13px] font-semibold text-[#DC2626]">
                {t(language, "linkWrong")}
                {triesLeft > 0 ? ` · ${tFill(language, "linkTriesLeft", { n: triesLeft })}` : ""}
              </p>
            )}
            {status === "shown" && (
              <p className="mt-3 text-center text-[13px] font-semibold text-[#6D28D9]">
                {t(language, "linkRevealed")}
              </p>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-3">
            {status !== "shown" ? (
              <>
                <div
                  ref={bankDropRef}
                  className="flex min-h-[52px] flex-wrap justify-center gap-2 rounded-[14px] border border-transparent px-1 py-1"
                >
                  {bank.map((tile, i) => {
                    const home = current?.puzzle.tiles[i];
                    const key = tile?.id || home?.id || `bank-hole-${i}`;
                    // Lifted chip: invisible spacer keeps width/position — no reflow, no outline.
                    if (!tile) {
                      return (
                        <span
                          key={key}
                          aria-hidden
                          className="invisible flex min-h-[46px] select-none items-center justify-center rounded-[14px] border border-transparent px-3.5 text-[15px] font-bold"
                        >
                          {home?.text || "·"}
                        </span>
                      );
                    }
                    const draggingThis =
                      drag?.moved && drag.origin.kind === "bank" && drag.tile.id === tile.id;
                    return (
                      <button
                        key={key}
                        type="button"
                        onPointerDown={(event) => beginDrag(event, tile, { kind: "bank" })}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        disabled={locked || status !== "play"}
                        className={[
                          "link-chip tap-target flex min-h-[46px] touch-none items-center justify-center rounded-[14px] border px-3.5 text-[15px] font-bold transition active:scale-[.96] disabled:opacity-40",
                          draggingThis ? "opacity-30" : "",
                        ].join(" ")}
                        style={{
                          background: UI.surface,
                          borderColor: UI.slotBorder,
                          color: UI.ink,
                          boxShadow: UI.tileShadow,
                        }}
                      >
                        {tile.text}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={useHint}
                    disabled={locked || status !== "play" || hintsLeft <= 0}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-white text-[14px] font-semibold text-[#475569] transition active:scale-[.99] disabled:opacity-40"
                  >
                    <Lightbulb size={16} className="text-[#F59E0B]" />
                    {t(language, "linkHint")}
                    {hintsLeft > 0 ? ` (${hintsLeft})` : ""}
                  </button>
                </div>
                <p className="text-center text-[11px] text-[#9AA3AD]">{t(language, "linkTapHint")}</p>
              </>
            ) : (
              <button
                type="button"
                onClick={continueAfterShownAnswer}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-[16px] font-bold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition active:scale-[.98]"
              >
                {t(language, "linkListenAndNext")}
              </button>
            )}
          </div>
        </div>
      )}

      {reviewEntry ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/35 p-3 sm:items-center"
          onClick={() => setReviewEntry(null)}
        >
          <div
            role="dialog"
            aria-modal
            className="w-full max-w-sm overflow-hidden rounded-[22px] bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative px-5 pb-5 pt-4">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setReviewEntry(null)}
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[#9AA3AD]"
              >
                <X size={18} />
              </button>
              <p className="pr-8 text-[12px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                {reviewEntry.success ? t(language, "linkNailed") : t(language, "linkRevealed")}
              </p>
              <p className="mt-3 text-[22px] font-bold leading-snug text-[#5B21B6]">
                {reviewEntry.item.puzzle.displaySentence}
              </p>
              <button
                type="button"
                onClick={() => listenAgain(reviewEntry.item.puzzle.displaySentence)}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] text-[14px] font-semibold text-[#475569] transition active:scale-[.99]"
              >
                <Volume2 size={16} className="text-[#7C3AED]" />
                {t(language, "linkListenAgain")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

