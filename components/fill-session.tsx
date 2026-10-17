"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, Lightbulb, Settings, Type } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t, tFill } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import {
  FILL_ROUND_SIZE,
  applyFillFullAnswer,
  applyFillHint,
  buildFillPuzzle,
  isFillComplete,
  isFillCorrect,
  isFillEligibleCard,
  nextFillSlotIndex,
  pickFillRoundCandidates,
  takeTileForChar,
  type FillPuzzle,
  type FillSlot,
  type FillTile,
} from "@/lib/fill-puzzle";
import {
  describeSoonestFillWait,
  readFillSrsState,
  recordFillWordResult,
} from "@/lib/fill-seen";
import {
  formatFillDuration,
  readFillStats,
  recordFillRound,
  type FillRoundResult,
  type FillStats,
} from "@/lib/fill-stats";
import { prefetchSpeech, prefetchSpeechQueue, speakText, unlockSpeech } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";

/** Hold after correct so the spoken word can finish. */
const REVEAL_MS = 3200;
const WRONG_MS = 380;
const HINTS_PER_WORD = 1;
/** After this many misses, unlock Show answer; at max, auto-reveal. */
const SHOW_ANSWER_AFTER_WRONGS = 2;
const MAX_WRONGS_PER_WORD = 3;

const UI = {
  bg: "#F5F7FA",
  surface: "#FFFFFF",
  ink: "#1E293B",
  muted: "#64748B",
  accent: "#0891B2",
  accentSoft: "#ECFEFF",
  accentBorder: "#22D3EE",
  slotEmpty: "#F1F5F9",
  slotBorder: "rgba(15, 23, 42, 0.08)",
  revealedBg: "#F8FAFC",
  revealedText: "#475569",
  tileBg: "#FFFFFF",
  tileShadow: "0 4px 14px rgba(15, 23, 42, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04)",
  correctBg: "#ECFDF5",
  correctBorder: "#10B981",
  correctText: "#065F46",
  wrongBg: "#FEF2F2",
  wrongBorder: "#F87171",
};

type RoundItem = {
  card: PracticeCard;
  puzzle: FillPuzzle;
};

function buildRound(cards: PracticeCard[]): RoundItem[] {
  const srs = typeof window !== "undefined" ? readFillSrsState() : { turn: 0, byId: {} };
  return pickFillRoundCandidates(cards, FILL_ROUND_SIZE, srs).map((card) => ({
    card,
    puzzle: buildFillPuzzle(card.target),
  }));
}

function formatFillRestLabel(language: Parameters<typeof t>[0]) {
  const wait = typeof window !== "undefined" ? describeSoonestFillWait() : null;
  if (!wait) return "…";
  if (wait.kind === "turns") return tFill(language, "fillRestInTurns", { n: wait.n });
  return formatFillDuration(wait.ms);
}

/* ——— Game SFX (Match-family: sparkle + clearer hits) ——— */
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
  const harm = ctx.createOscillator();
  const g = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const delay = ctx.createDelay(0.35);
  const delayGain = ctx.createGain();

  osc.type = type;
  harm.type = "triangle";
  osc.frequency.setValueAtTime(freq, start);
  harm.frequency.setValueAtTime(freq * 2.01, start);
  harm.frequency.exponentialRampToValueAtTime(freq * 1.99, start + dur);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(3200, start);
  filter.Q.setValueAtTime(0.55, start);

  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.014);
  g.gain.exponentialRampToValueAtTime(gain * 0.5, start + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  delay.delayTime.value = 0.045;
  delayGain.gain.value = 0.2;

  osc.connect(filter);
  harm.connect(filter);
  filter.connect(g);
  g.connect(out);
  g.connect(delay);
  delay.connect(delayGain);
  delayGain.connect(out);

  osc.start(start);
  harm.start(start);
  osc.stop(start + dur + 0.05);
  harm.stop(start + dur + 0.05);
}

function sparkle(start: number, dur = 0.08, gain = 0.03) {
  const ctx = audioCtx();
  const out = dest();
  if (!ctx || !out) return;

  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(2600, start);
  filter.Q.setValueAtTime(1.15, start);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(out);
  src.start(start);
  src.stop(start + dur + 0.02);
}

function playSelect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  tone(720, t0, 0.055, 0.038, "sine");
  sparkle(t0, 0.035, 0.02);
}

function playCorrect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  sparkle(t0, 0.07, 0.028);
  tone(523.25, t0, 0.11, 0.062, "triangle");
  tone(659.25, t0 + 0.05, 0.12, 0.068, "sine");
  tone(783.99, t0 + 0.1, 0.15, 0.07, "sine");
  tone(1046.5, t0 + 0.16, 0.2, 0.05, "triangle");
}

function playWrong() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  tone(196, t0, 0.13, 0.05, "triangle");
  tone(164.81, t0 + 0.07, 0.14, 0.042, "sine");
}

function playWin() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
    tone(freq, t0 + i * 0.065, 0.15 + i * 0.015, 0.055 - i * 0.004, i % 2 ? "sine" : "triangle");
  });
  sparkle(t0 + 0.1, 0.12, 0.032);
}

function emptyPlacements(slots: FillSlot[]) {
  return slots.map(() => null as string | null);
}

/** Shrink tile geometry so every letter stays on one row inside `avail` px. */
function computeFillSlotMetrics(slots: FillSlot[], avail: number, revealing: boolean) {
  const units = slots.filter((s) => s.kind !== "space").length;
  const spaces = slots.filter((s) => s.kind === "space").length;
  const n = Math.max(1, slots.length);
  const unitCount = Math.max(1, units);
  const width = Math.max(0, avail);

  let gap = revealing ? 2 : 6;
  const spaceW = revealing ? 6 : 12;
  let tileW = revealing ? 30 : 40

  const totalW = (tw: number, g: number, sw: number) =>
    unitCount * tw + spaces * sw + Math.max(0, n - 1) * g;

  while (tileW > 14 && totalW(tileW, gap, spaceW) > width) {
    tileW -= 1;
    if (!revealing) {
      if (tileW < 30) gap = 4;
      if (tileW < 26) gap = 3;
      if (tileW < 22) gap = 2;
    }
  }
  if (totalW(tileW, gap, spaceW) > width) {
    const budget = width - spaces * spaceW - Math.max(0, n - 1) * gap;
    tileW = Math.max(14, Math.floor(budget / unitCount));
  }

  const tileH = revealing ? Math.max(28, Math.round(tileW * 1.2)) : Math.round(tileW * (44 / 36));
  const font = revealing
    ? Math.max(16, Math.min(36, tileW + 6))
    : Math.max(11, Math.min(18, Math.round(tileW * 0.5)));

  return { tileW, tileH, font, gap, spaceW };
}

export function FillSession({ cards }: { cards: PracticeCard[] }) {
  const { language, targetLanguage } = useLanguage();
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const winPlayed = useRef(false);
  const roundStartedAt = useRef(Date.now());
  const hintsUsedRef = useRef(0);
  const recordedRef = useRef(false);

  const initial = useMemo(() => buildRound(cards), []);
  const [round, setRound] = useState<RoundItem[]>(initial);
  const [index, setIndex] = useState(0);
  const [slots, setSlots] = useState<FillSlot[]>(() => initial[0]?.puzzle.slots ?? []);
  const [tiles, setTiles] = useState<FillTile[]>(() => initial[0]?.puzzle.tiles ?? []);
  const [placements, setPlacements] = useState<(string | null)[]>(() =>
    emptyPlacements(initial[0]?.puzzle.slots ?? []),
  );
  const [activeSlot, setActiveSlot] = useState(() =>
    nextFillSlotIndex(initial[0]?.puzzle.slots ?? [], emptyPlacements(initial[0]?.puzzle.slots ?? [])),
  );
  const [hintsLeft, setHintsLeft] = useState(HINTS_PER_WORD);
  const [wrongs, setWrongs] = useState(0);
  const [status, setStatus] = useState<"play" | "reveal" | "wrong">("play");
  const [locked, setLocked] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [roundResult, setRoundResult] = useState<FillRoundResult | null>(null);
  const [fillStats, setFillStats] = useState<FillStats>(() => readFillStats());
  const revealTimers = useRef<number[]>([]);
  const slotsRowRef = useRef<HTMLDivElement>(null);
  const [slotMetrics, setSlotMetrics] = useState(() =>
    computeFillSlotMetrics(initial[0]?.puzzle.slots ?? [], 360, false),
  );

  const total = round.length;
  const current = round[index];
  const progressed = solvedCount + failedCount;
  const done = total > 0 && progressed >= total;
  const speechLang = appLangToSpeechLang(targetLanguage);
  const revealing = status === "reveal";
  const triesLeft = Math.max(0, MAX_WRONGS_PER_WORD - wrongs);
  const canShowAnswer = wrongs >= SHOW_ANSWER_AFTER_WRONGS || hintsLeft <= 0;

  useLayoutEffect(() => {
    const el = slotsRowRef.current;
    if (!el) return;
    const update = () => {
      setSlotMetrics(computeFillSlotMetrics(slots, el.clientWidth, revealing));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [slots, revealing]);

  function speakWord(text: string) {
    unlockSpeech();
    // force: play even if auto-sound is off after a correct fill
    speakText(text, { lang: speechLang, force: true });
  }

  function clearRevealTimers() {
    for (const id of revealTimers.current) window.clearTimeout(id);
    revealTimers.current = [];
  }

  function loadItem(item: RoundItem | undefined) {
    if (!item) return;
    clearRevealTimers();
    const { puzzle } = item;
    const nextPlacements = emptyPlacements(puzzle.slots);
    setSlots(puzzle.slots);
    setTiles(puzzle.tiles);
    setPlacements(nextPlacements);
    setActiveSlot(nextFillSlotIndex(puzzle.slots, nextPlacements));
    setHintsLeft(HINTS_PER_WORD);
    setWrongs(0);
    setStatus("play");
    setLocked(false);
    // Warm TTS for this word first so correct → speech feels instant
    void prefetchSpeech(item.card.target, { lang: speechLang });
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
    loadItem(items[0]);
    const texts = items.map((r) => r.card.target).filter(Boolean);
    if (texts[0]) void prefetchSpeech(texts[0], { lang: speechLang });
    if (texts.length > 1) void prefetchSpeechQueue(texts.slice(1), { lang: speechLang });
  }

  useEffect(() => {
    const texts = initial.map((r) => r.card.target).filter(Boolean);
    // Defer TTS warm until after first paint so Fill opens instantly.
    let idleId = 0;
    let timeoutId = 0;
    const warm = () => {
      if (texts[0]) void prefetchSpeech(texts[0], { lang: speechLang });
      if (texts.length > 1) void prefetchSpeechQueue(texts.slice(1), { lang: speechLang });
    };
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    if (typeof ric === "function") {
      idleId = ric(() => warm(), { timeout: 600 });
    } else {
      timeoutId = window.setTimeout(warm, 0);
    }
    return () => {
      clearRevealTimers();
      const cancel = (
        window as Window & { cancelIdleCallback?: (id: number) => void }
      ).cancelIdleCallback;
      if (idleId && typeof cancel === "function") cancel(idleId);
      if (timeoutId) window.clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (done && total > 0 && !winPlayed.current) {
      winPlayed.current = true;
      playWin();
    }
    if (done && total > 0 && !recordedRef.current) {
      recordedRef.current = true;
      const result = recordFillRound({
        solved: solvedCount,
        total,
        hintsUsed: hintsUsedRef.current,
        durationMs: Date.now() - roundStartedAt.current,
      });
      setRoundResult(result);
      setFillStats(readFillStats());
    }
  }, [done, total, solvedCount]);

  function restart() {
    applyRound(buildRound(cardsRef.current));
  }

  function placeTile(tile: FillTile) {
    if (locked || status !== "play" || activeSlot < 0) return;
    const slot = slots[activeSlot];
    if (!slot || slot.kind !== "letter" || slot.revealed || placements[activeSlot]) return;

    playSelect();
    const nextPlacements = [...placements];
    nextPlacements[activeSlot] = tile.char;
    const nextTiles = tiles.filter((t) => t.id !== tile.id);
    setPlacements(nextPlacements);
    setTiles(nextTiles);
    const nextActive = nextFillSlotIndex(slots, nextPlacements, activeSlot + 1);
    setActiveSlot(nextActive);

    if (isFillComplete(slots, nextPlacements)) {
      checkAnswer(nextPlacements);
    }
  }

  function clearSlot(slotIndex: number) {
    if (locked || status !== "play") return;
    const slot = slots[slotIndex];
    if (!slot || slot.kind !== "letter" || slot.revealed) return;
    const placed = placements[slotIndex];
    if (!placed) {
      setActiveSlot(slotIndex);
      return;
    }
    playSelect();
    const nextPlacements = [...placements];
    nextPlacements[slotIndex] = null;
    setPlacements(nextPlacements);
    setTiles((prev) => softPushTile(prev, placed));
    setActiveSlot(slotIndex);
    setStatus("play");
  }

  function advanceAfterWord(success: boolean) {
    const nextSolved = success ? solvedCount + 1 : solvedCount;
    const nextFailed = success ? failedCount : failedCount + 1;
    if (success) setSolvedCount(nextSolved);
    else setFailedCount(nextFailed);
    const nextProgressed = nextSolved + nextFailed;
    if (nextProgressed >= total) {
      setLocked(false);
      return;
    }
    const nextIndex = index + 1;
    setIndex(nextIndex);
    loadItem(round[nextIndex]);
  }

  function finishWord(success: boolean) {
    if (!current) return;
    recordFillWordResult(current.card.id, success);
    const word = current.card.target;
    speakWord(word);
    if (success) playCorrect();
    setStatus("reveal");
    setTiles([]);
    const upcoming = round[index + 1]?.card.target;
    if (upcoming) void prefetchSpeech(upcoming, { lang: speechLang });
    clearRevealTimers();
    revealTimers.current.push(
      window.setTimeout(() => {
        advanceAfterWord(success);
      }, REVEAL_MS),
    );
  }

  /** Reveal the full word after the learner is stuck (not always available). */
  function showAnswer() {
    if (!current || locked) return;
    if (status !== "play" && status !== "wrong") return;
    if (!canShowAnswer) return;
    setLocked(true);
    setSlots(applyFillFullAnswer(slots));
    setPlacements(emptyPlacements(slots));
    setTiles([]);
    finishWord(false);
  }

  function checkAnswer(nextPlacements = placements) {
    if (!current || locked) return;
    const ok = isFillCorrect(slots, nextPlacements, current.puzzle.answerNorm);
    setLocked(true);
    if (ok) {
      finishWord(true);
      return;
    }
    const nextWrongs = wrongs + 1;
    setWrongs(nextWrongs);
    playWrong();
    setStatus("wrong");
    window.setTimeout(() => {
      if (nextWrongs >= MAX_WRONGS_PER_WORD) {
        setSlots(applyFillFullAnswer(slots));
        setPlacements(emptyPlacements(slots));
        setTiles([]);
        finishWord(false);
        return;
      }
      // Return placed letters to the bank and reset user fills.
      const returned: FillTile[] = [];
      const cleared = nextPlacements.map((ch, i) => {
        if (ch && slots[i] && !slots[i].revealed) {
          returned.push({ id: `ret-${Date.now()}-${i}-${ch}`, char: ch });
          return null;
        }
        return ch;
      });
      setPlacements(cleared);
      setTiles((prev) => softShuffleTiles([...prev, ...returned]));
      setActiveSlot(nextFillSlotIndex(slots, cleared));
      setStatus("play");
      setLocked(false);
    }, WRONG_MS);
  }

  function useHint() {
    if (locked || status !== "play" || hintsLeft <= 0) return;
    const { slots: nextSlots, removeChar, slotIndex } = applyFillHint(slots, placements);
    if (slotIndex < 0 || !removeChar) return;
    playSelect();
    // Clear any user letter in that slot back to bank first
    let nextTiles = tiles;
    const nextPlacements = [...placements];
    if (nextPlacements[slotIndex]) {
      const pushed = softPushTile(nextTiles, nextPlacements[slotIndex]!);
      nextTiles = pushed;
      nextPlacements[slotIndex] = null;
    }
    const taken = takeTileForChar(nextTiles, removeChar);
    setSlots(nextSlots);
    setTiles(taken.tiles);
    setPlacements(nextPlacements);
    hintsUsedRef.current += 1;
    setHintsLeft((h) => h - 1);
    setActiveSlot(nextFillSlotIndex(nextSlots, nextPlacements));
  }

  if (!total) {
    const hasEligible = cards.some((card) => isFillEligibleCard(card));
    const restLabel = formatFillRestLabel(language);
    const resting = hasEligible;
    return (
      <div className="space-y-5 text-center">
        <Link href="/games" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "games")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">FILL</h1>
          <p className="mt-3 text-sm text-muted">
            {resting
              ? tFill(language, "fillWordsResting", { t: restLabel })
              : t(language, "addWordsFirst")}
          </p>
          {resting ? (
            <button type="button" onClick={restart} className="duo-btn mt-6">
              {t(language, "playAgain")}
            </button>
          ) : (
            <Link href="/cards/new" className="duo-btn mt-6">
              {t(language, "addWordCta")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const progress = total ? Math.min(1, progressed / total) : 0;
  const clue = (current?.card.translation || "").trim();

  return (
    <div
      className="relative mx-auto flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] max-w-md flex-col overflow-hidden"
      style={{ background: UI.bg }}
    >
      {revealing ? (
        <div
          className="fill-reveal-wash pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 45% at 50% 42%, rgba(8, 145, 178, 0.1), transparent 68%)",
          }}
          aria-hidden
        />
      ) : null}

      <header className="relative z-[1] -mx-3 mb-1.5 flex shrink-0 items-center justify-between bg-white px-3 py-2.5 shadow-sm">
        <Link href="/games" aria-label={t(language, "back")} className="text-[#555]">
          <ArrowLeft size={22} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#CFFAFE] text-[#0E7490]">
            <Type size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">FILL</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      <div className="relative z-[1] mb-2 flex shrink-0 items-center justify-between gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between text-[12px] text-muted">
            <span>
              {t(language, "fill")} · {progressed}/{total}
            </span>
            <button type="button" onClick={restart} className="font-medium text-accent" disabled={revealing}>
              {t(language, "newRound")}
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full transition-[width] duration-300 ease-out"
              style={{
                width: `${progress * 100}%`,
                background: "linear-gradient(90deg, #06B6D4, #0891B2)",
              }}
            />
          </div>
        </div>
      </div>

      {done ? (
        <div className="relative z-[1] flex flex-1 flex-col items-center justify-center text-center">
          <div className="w-full max-w-sm rounded-[20px] bg-white px-6 py-8 shadow-[0_10px_40px_rgba(15,23,42,0.08)]">
            <p className="text-[22px] font-bold text-[#333]">{t(language, "fillAllDone")}</p>
            <p className="mt-1 text-[28px] leading-none tracking-wide text-[#F59E0B]" aria-hidden>
              {"★".repeat(roundResult?.stars ?? 0)}
              {"☆".repeat(Math.max(0, 3 - (roundResult?.stars ?? 0)))}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2 text-left text-[13px]">
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillScore")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{roundResult?.score ?? 0}</p>
              </div>
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillBest")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{fillStats.bestScore}</p>
              </div>
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillHintsUsed")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{roundResult?.hintsUsed ?? 0}</p>
              </div>
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillTime")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">
                  {formatFillDuration(roundResult?.durationMs ?? 0)}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-muted">{t(language, "fillNewRoundHint")}</p>
            <button type="button" onClick={restart} className="duo-btn mt-6 w-48">
              {t(language, "playAgain")}
            </button>
          </div>
          <Link href="/games" className="mt-5 text-sm font-medium text-muted">
            {t(language, "games")}
          </Link>
        </div>
      ) : (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col">
          {/* Clue → evolves into learned meta (same box, no remount of letters) */}
          <div
            className={[
              "shrink-0 rounded-[18px] bg-white px-5 shadow-[0_4px_18px_rgba(15,23,42,0.06)] transition-all duration-300",
              revealing ? "border border-[rgba(8,145,178,0.3)] py-4 text-center" : "py-5",
            ].join(" ")}
          >
            {revealing ? (
              <div className="fill-reveal-meta">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0891B2]">
                  {t(language, "fillLearned")}
                </p>
                {clue ? (
                  <p className="mt-2 text-[15px] font-medium leading-snug text-[#64748B]">{clue}</p>
                ) : null}
              </div>
            ) : (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                  {t(language, "fillMeaning")}
                </p>
                <p className="mt-2 text-[22px] font-semibold leading-snug tracking-[-0.02em] text-[#1E293B]">
                  {clue}
                </p>
              </>
            )}
          </div>

          {/* Same slot nodes — morph into the final word look (always one row). */}
          <div
            ref={slotsRowRef}
            className={[
              "mt-5 flex min-h-[72px] w-full flex-nowrap items-center justify-center overflow-x-hidden px-1",
              revealing ? "fill-slots-reveal" : "",
              status === "wrong" ? "animate-[shake_0.28s_ease-in-out]" : "",
            ].join(" ")}
            style={{ gap: slotMetrics.gap }}
            aria-live={revealing ? "polite" : undefined}
          >
            {slots.map((slot, i) => {
              if (slot.kind === "space") {
                return (
                  <span
                    key={`sp-${i}`}
                    className="inline-block shrink-0"
                    style={{ width: slotMetrics.spaceW }}
                    aria-hidden
                  />
                );
              }
              if (slot.kind === "punct") {
                return (
                  <span
                    key={`pu-${i}`}
                    className={[
                      "fill-slot-tile flex shrink-0 items-end justify-center font-semibold",
                      revealing ? "text-[#0E7490]" : "pb-2 text-[#64748B]",
                    ].join(" ")}
                    style={{
                      width: Math.max(10, Math.round(slotMetrics.tileW * 0.55)),
                      height: slotMetrics.tileH,
                      fontSize: slotMetrics.font,
                    }}
                  >
                    {slot.char}
                  </span>
                );
              }

              const placed = placements[i];
              const shown = slot.revealed ? slot.char : placed;
              const isActive = activeSlot === i && !slot.revealed && !placed && status === "play";
              const isRevealed = slot.revealed;
              const isFilled = Boolean(placed);

              let bg = UI.slotEmpty;
              let border = UI.slotBorder;
              let color = UI.ink;
              let shadow = "none";

              if (revealing) {
                bg = "transparent";
                border = "transparent";
                color = "#0E7490";
                shadow = "none";
              } else if (status === "wrong" && !isRevealed) {
                bg = UI.wrongBg;
                border = UI.wrongBorder;
                color = "#B91C1C";
              } else if (isActive) {
                bg = UI.accentSoft;
                border = UI.accentBorder;
                shadow = "0 0 0 3px rgba(34, 211, 238, 0.28)";
              } else if (isRevealed) {
                bg = UI.revealedBg;
                color = UI.revealedText;
              } else if (isFilled) {
                bg = UI.surface;
                border = "rgba(8, 145, 178, 0.35)";
                shadow = "0 2px 8px rgba(8, 145, 178, 0.12)";
              }

              return (
                <button
                  key={`sl-${i}`}
                  type="button"
                  onClick={() => clearSlot(i)}
                  disabled={locked || isRevealed || revealing}
                  className={[
                    "fill-slot-tile flex shrink-0 items-center justify-center border font-bold disabled:cursor-default",
                    revealing ? "" : "rounded-[12px] active:scale-[.96]",
                  ].join(" ")}
                  style={{
                    width: slotMetrics.tileW,
                    height: slotMetrics.tileH,
                    fontSize: slotMetrics.font,
                    background: bg,
                    borderColor: border,
                    color,
                    boxShadow: shadow,
                  }}
                  aria-label={shown || t(language, "fillEmptySlot")}
                >
                  <span className={shown ? "" : "opacity-25"}>{shown || "·"}</span>
                </button>
              );
            })}
          </div>

          {status === "wrong" && (
            <p className="mt-3 text-center text-[13px] font-semibold text-[#DC2626]">
              {t(language, "fillWrong")}
              {triesLeft > 0 ? ` · ${tFill(language, "fillTriesLeft", { n: triesLeft })}` : ""}
            </p>
          )}

          {/* Letter bank — fades away on reveal, no remount of word */}
          <div
            className={[
              "mt-auto flex flex-col gap-3 pb-2 pt-6 transition-all duration-500",
              revealing ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100",
            ].join(" ")}
            aria-hidden={revealing}
          >
            <div className="flex flex-wrap justify-center gap-2">
              {tiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => placeTile(tile)}
                  disabled={locked || status !== "play" || activeSlot < 0}
                  className="tap-target flex h-12 min-w-[42px] items-center justify-center rounded-[14px] border px-3 text-[17px] font-bold transition active:scale-[.96] disabled:opacity-40"
                  style={{
                    background: UI.tileBg,
                    borderColor: UI.slotBorder,
                    color: UI.ink,
                    boxShadow: UI.tileShadow,
                  }}
                >
                  {tile.char}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={useHint}
                disabled={locked || status !== "play" || hintsLeft <= 0}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-white text-[14px] font-semibold text-[#475569] transition active:scale-[.99] disabled:opacity-40"
              >
                <Lightbulb size={16} className="text-[#F59E0B]" />
                {t(language, "fillHint")}
                {hintsLeft > 0 ? ` (${hintsLeft})` : ""}
              </button>
              <button
                type="button"
                onClick={showAnswer}
                disabled={locked || status !== "play" || !canShowAnswer}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-white text-[14px] font-semibold text-[#475569] transition active:scale-[.99] disabled:opacity-40"
              >
                <Eye size={16} className="text-[#0891B2]" />
                {t(language, "fillShowAnswer")}
              </button>
            </div>

            <p className="text-center text-[11px] text-[#9AA3AD]">{t(language, "fillTapHint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function softPushTile(tiles: FillTile[], char: string): FillTile[] {
  return softShuffleTiles([...tiles, { id: `back-${Date.now()}-${char}-${Math.random()}`, char }]);
}

function softShuffleTiles(tiles: FillTile[]) {
  const next = [...tiles];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
