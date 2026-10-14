"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lightbulb, Link2, Settings } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet } from "@/lib/practice-priority";
import {
  LINK_ROUND_SIZE,
  applyLinkHint,
  buildLinkPuzzle,
  isLinkComplete,
  isLinkCorrect,
  isLinkEligibleCard,
  nextLinkSlotIndex,
  type LinkPuzzle,
  type LinkTile,
} from "@/lib/link-puzzle";
import {
  formatLinkDuration,
  readLinkStats,
  recordLinkRound,
  type LinkRoundResult,
  type LinkStats,
} from "@/lib/link-stats";
import { prefetchSpeech, prefetchSpeechQueue, speakText, unlockSpeech } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";

const REVEAL_MS = 2800;
const WRONG_MS = 420;
const HINTS_PER_SENTENCE = 1;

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

function pickPool(
  cards: PracticeCard[],
  lang: { nativeLanguage?: string | null; targetLanguage?: string | null },
  excludeIds: string[] = [],
) {
  const eligible = cards.filter((card) => isLinkEligibleCard(card, lang));
  return pickPracticeSet(eligible, LINK_ROUND_SIZE, {
    excludeIds,
    requireTranslation: false,
    bandMultiplier: 2.4,
  });
}

function buildRound(
  pool: PracticeCard[],
  lang: { nativeLanguage?: string | null; targetLanguage?: string | null },
): RoundItem[] {
  return pool.map((card) => ({
    card,
    puzzle: buildLinkPuzzle(card, lang),
  }));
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
  const previousIds = useRef<string[]>([]);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const winPlayed = useRef(false);
  const roundStartedAt = useRef(Date.now());
  const hintsUsedRef = useRef(0);
  const recordedRef = useRef(false);
  const revealTimers = useRef<number[]>([]);

  const initial = useMemo(
    () => buildRound(pickPool(cards, langOpts), langOpts),
    // First paint only — later rounds use startFresh with current langOpts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [round, setRound] = useState<RoundItem[]>(initial);
  const [index, setIndex] = useState(0);
  const [placements, setPlacements] = useState<(LinkTile | null)[]>(() =>
    emptyPlacements(initial[0]?.puzzle.tokens.length ?? 0),
  );
  const [bank, setBank] = useState<LinkTile[]>(() => initial[0]?.puzzle.tiles ?? []);
  const [hintsLeft, setHintsLeft] = useState(HINTS_PER_SENTENCE);
  const [status, setStatus] = useState<"play" | "reveal" | "wrong">("play");
  const [locked, setLocked] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [shake, setShake] = useState(false);
  const [roundResult, setRoundResult] = useState<LinkRoundResult | null>(null);
  const [linkStats, setLinkStats] = useState<LinkStats>(() => readLinkStats());

  const total = round.length;
  const current = round[index];
  const done = total > 0 && solvedCount >= total;
  const speechLang = appLangToSpeechLang(targetLanguage);
  const progress = total ? Math.min(1, solvedCount / total) : 0;
  const revealing = status === "reveal";

  function clearRevealTimers() {
    for (const id of revealTimers.current) window.clearTimeout(id);
    revealTimers.current = [];
  }

  function loadItem(item: RoundItem | undefined) {
    if (!item) return;
    clearRevealTimers();
    setPlacements(emptyPlacements(item.puzzle.tokens.length));
    setBank(item.puzzle.tiles);
    setHintsLeft(HINTS_PER_SENTENCE);
    setStatus("play");
    setLocked(false);
    setShake(false);
    void prefetchSpeech(item.puzzle.displaySentence, { lang: speechLang });
  }

  function applyRound(items: RoundItem[]) {
    previousIds.current = items.map((r) => r.card.id);
    winPlayed.current = false;
    recordedRef.current = false;
    hintsUsedRef.current = 0;
    roundStartedAt.current = Date.now();
    setRoundResult(null);
    setRound(items);
    setIndex(0);
    setSolvedCount(0);
    loadItem(items[0]);
    const texts = items.map((r) => r.puzzle.displaySentence).filter(Boolean);
    if (texts[0]) void prefetchSpeech(texts[0], { lang: speechLang });
    if (texts.length > 1) void prefetchSpeechQueue(texts.slice(1), { lang: speechLang });
  }

  useEffect(() => {
    const texts = initial.map((r) => r.puzzle.displaySentence).filter(Boolean);
    let idleId = 0;
    let timeoutId = 0;
    const warm = () => {
      if (texts[0]) void prefetchSpeech(texts[0], { lang: speechLang });
      if (texts.length > 1) void prefetchSpeechQueue(texts.slice(1), { lang: speechLang });
    };
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    if (typeof ric === "function") idleId = ric(() => warm(), { timeout: 600 });
    else timeoutId = window.setTimeout(warm, 0);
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
      const result = recordLinkRound({
        solved: solvedCount,
        total,
        hintsUsed: hintsUsedRef.current,
        durationMs: Date.now() - roundStartedAt.current,
      });
      setRoundResult(result);
      setLinkStats(readLinkStats());
    }
  }, [done, total, solvedCount]);

  function restart() {
    applyRound(
      buildRound(pickPool(cardsRef.current, langOpts, previousIds.current), langOpts),
    );
  }

  function placeTile(tile: LinkTile) {
    if (locked || status !== "play" || !current) return;
    const slot = nextLinkSlotIndex(placements);
    if (slot < 0) return;
    playSelect();
    const nextPlacements = [...placements];
    nextPlacements[slot] = tile;
    const nextBank = bank.filter((t) => t.id !== tile.id);
    setPlacements(nextPlacements);
    setBank(nextBank);
    if (isLinkComplete(nextPlacements, current.puzzle.tokens.length)) {
      checkAnswer(nextPlacements);
    }
  }

  function clearSlot(slotIndex: number) {
    if (locked || status !== "play") return;
    const tile = placements[slotIndex];
    if (!tile) return;
    playSelect();
    const nextPlacements = [...placements];
    nextPlacements[slotIndex] = null;
    setPlacements(nextPlacements);
    setBank((prev) => softShuffleBank([...prev, tile]));
    setStatus("play");
  }

  function checkAnswer(nextPlacements = placements) {
    if (!current || locked) return;
    const ok = isLinkCorrect(nextPlacements, current.puzzle.answerNorm);
    setLocked(true);
    if (ok) {
      unlockSpeech();
      speakText(current.puzzle.displaySentence, { lang: speechLang, force: true });
      playCorrect();
      setStatus("reveal");
      const upcoming = round[index + 1]?.puzzle.displaySentence;
      if (upcoming) void prefetchSpeech(upcoming, { lang: speechLang });
      clearRevealTimers();
      revealTimers.current.push(
        window.setTimeout(() => {
          const nextSolved = solvedCount + 1;
          setSolvedCount(nextSolved);
          if (nextSolved >= total) {
            setLocked(false);
            return;
          }
          const nextIndex = index + 1;
          setIndex(nextIndex);
          loadItem(round[nextIndex]);
        }, REVEAL_MS),
      );
      return;
    }
    playWrong();
    setStatus("wrong");
    setShake(true);
    window.setTimeout(() => {
      const returned = nextPlacements.filter(Boolean) as LinkTile[];
      setPlacements(emptyPlacements(current.puzzle.tokens.length));
      setBank(softShuffleBank(returned));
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

  if (!total) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/games" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "games")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">LINK</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "linkNeedExamples")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">
            {t(language, "addWordCta")}
          </Link>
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
            <Link2 size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">LINK</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      <div className="relative z-[1] mb-2 flex shrink-0 items-center justify-between gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between text-[12px] text-muted">
            <span>
              {t(language, "link")} · {solvedCount}/{total}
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
                background: "linear-gradient(90deg, #A78BFA, #7C3AED)",
              }}
            />
          </div>
        </div>
      </div>

      {done ? (
        <div className="relative z-[1] flex flex-1 flex-col items-center justify-center text-center">
          <div className="w-full max-w-sm rounded-[20px] bg-white px-6 py-8 shadow-[0_10px_40px_rgba(15,23,42,0.08)]">
            <p className="text-[22px] font-bold text-[#333]">{t(language, "linkAllDone")}</p>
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
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{linkStats.bestScore}</p>
              </div>
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillHintsUsed")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">{roundResult?.hintsUsed ?? 0}</p>
              </div>
              <div className="rounded-[14px] bg-[#F8FAFC] px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{t(language, "fillTime")}</p>
                <p className="mt-0.5 text-[18px] font-bold text-[#0F172A]">
                  {formatLinkDuration(roundResult?.durationMs ?? 0)}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-muted">{t(language, "linkNewRoundHint")}</p>
            <button type="button" onClick={restart} className="duo-btn mt-6 w-48">
              {t(language, "playAgain")}
            </button>
          </div>
          <Link href="/games" className="mt-5 text-sm font-medium text-muted">
            {t(language, "games")}
          </Link>
        </div>
      ) : (
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col px-1 pb-2">
          <div className="mb-3 rounded-[16px] bg-white px-4 py-3 shadow-soft">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
              {t(language, "linkClue")}
            </p>
            <p className="mt-1 text-[16px] font-semibold leading-snug text-[#1E293B]">
              {current?.puzzle.clue}
            </p>
          </div>

          <div
            className={[
              "mb-4 rounded-[18px] px-3 py-4 transition-colors",
              revealing ? "bg-white shadow-soft" : "",
              shake ? "link-rail-shake" : "",
            ].join(" ")}
            style={{ background: revealing ? UI.surface : UI.railBg }}
          >
            {revealing ? (
              <p className="link-reveal-sentence text-center text-[22px] font-bold leading-snug text-[#5B21B6]">
                {current?.puzzle.displaySentence}
              </p>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                {placements.map((tile, i) => (
                  <button
                    key={`slot-${i}`}
                    type="button"
                    onClick={() => clearSlot(i)}
                    disabled={locked || !tile}
                    className={[
                      "link-slot min-h-[44px] min-w-[52px] rounded-[12px] border px-2.5 text-[15px] font-semibold transition active:scale-[.97]",
                      tile
                        ? "border-violet-300 bg-white text-[#4C1D95] shadow-sm"
                        : "border-dashed border-[#CBD5E1] bg-white/60 text-[#94A3B8]",
                    ].join(" ")}
                    aria-label={tile?.text || t(language, "linkEmptySlot")}
                  >
                    {tile?.text || "·"}
                  </button>
                ))}
              </div>
            )}
            {status === "wrong" && (
              <p className="mt-3 text-center text-[13px] font-semibold text-[#DC2626]">
                {t(language, "linkWrong")}
              </p>
            )}
          </div>

          <div
            className={[
              "mt-auto flex flex-col gap-3 transition-all duration-400",
              revealing ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100",
            ].join(" ")}
            aria-hidden={revealing}
          >
            <div className="flex flex-wrap justify-center gap-2">
              {bank.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => placeTile(tile)}
                  disabled={locked || status !== "play"}
                  className="link-chip tap-target flex min-h-[46px] items-center justify-center rounded-[14px] border px-3.5 text-[15px] font-bold transition active:scale-[.96] disabled:opacity-40"
                  style={{
                    background: UI.surface,
                    borderColor: UI.slotBorder,
                    color: UI.ink,
                    boxShadow: UI.tileShadow,
                  }}
                >
                  {tile.text}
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
                {t(language, "linkHint")}
                {hintsLeft > 0 ? ` (${hintsLeft})` : ""}
              </button>
            </div>
            <p className="text-center text-[11px] text-[#9AA3AD]">{t(language, "linkTapHint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function softShuffleBank(tiles: LinkTile[]) {
  const next = [...tiles];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
