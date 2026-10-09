"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Settings, Shuffle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet, softShuffle } from "@/lib/practice-priority";
import { prefetchSpeechQueue, speakText, unlockSpeech } from "@/lib/speech";

/** Fit 7 pairs on one screen. */
const PAIR_COUNT = 7;
/** Brief hold so the pair is readable — keep the game snappy. */
/** Hold on green “hit”, then collect dissolve. */
const MATCH_HOLD_MS = 360;
const MATCH_FADE_MS = 400;
const WRONG_MS = 260;

type Tile = {
  id: string;
  cardId: string;
  text: string;
  side: "word" | "meaning";
};

/** Premium tile palette — cool words, warm meanings, shared depth. */
const TILE = {
  idleBg: "#FFFFFF",
  idleBorder: "rgba(15, 23, 42, 0.06)",
  idleText: "#1E293B",
  idleShadow: "0 4px 14px rgba(15, 23, 42, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04)",
  wordAccent: "#1565C0",
  meaningAccent: "#0D9488",
  activeBg: "#EFF6FF",
  activeBorder: "#3B82F6",
  activeText: "#1E3A8A",
  activeShadow: "0 10px 24px rgba(37, 99, 235, 0.22), 0 2px 6px rgba(15, 23, 42, 0.06)",
  matchedBg: "#ECFDF5",
  matchedBorder: "#10B981",
  matchedText: "#065F46",
  matchedShadow: "0 12px 28px rgba(16, 185, 129, 0.28), 0 2px 6px rgba(15, 23, 42, 0.05)",
};

function pickPool(cards: PracticeCard[], excludeIds: string[] = []) {
  return pickPracticeSet(cards, PAIR_COUNT, {
    excludeIds,
    requireTranslation: true,
    bandMultiplier: 2.4,
  });
}

function buildRound(pool: PracticeCard[]) {
  const words: Tile[] = pool.map((card) => ({
    id: `w-${card.id}`,
    cardId: card.id,
    text: card.target,
    side: "word",
  }));
  const meanings: Tile[] = pool.map((card) => ({
    id: `m-${card.id}`,
    cardId: card.id,
    text: (card.translation || "").trim(),
    side: "meaning",
  }));
  return {
    words: softShuffle(words),
    meanings: softShuffle(meanings),
    total: pool.length,
    ids: pool.map((card) => card.id),
  };
}

/* ——— Soft, game-like SFX (Web Audio) ——— */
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
    masterOut.gain.value = 0.85;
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
  filter.frequency.setValueAtTime(2800, start);
  filter.Q.setValueAtTime(0.55, start);

  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.018);
  g.gain.exponentialRampToValueAtTime(gain * 0.45, start + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  delay.delayTime.value = 0.055;
  delayGain.gain.value = 0.22;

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

function sparkle(start: number, dur = 0.08, gain = 0.028) {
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
  filter.frequency.setValueAtTime(2400, start);
  filter.Q.setValueAtTime(1.2, start);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.008);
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
  const t = ctx.currentTime;
  tone(660, t, 0.06, 0.028, "sine");
  sparkle(t, 0.04, 0.016);
}

function playCorrect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  sparkle(t, 0.07, 0.022);
  tone(523.25, t, 0.12, 0.048, "triangle");
  tone(659.25, t + 0.055, 0.13, 0.052, "sine");
  tone(783.99, t + 0.11, 0.16, 0.055, "sine");
  tone(1046.5, t + 0.18, 0.22, 0.04, "triangle");
}

function playWrong() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(196, t, 0.12, 0.038, "triangle");
  tone(164.81, t + 0.08, 0.14, 0.03, "sine");
}

function playWin() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
  notes.forEach((freq, i) => {
    tone(freq, t + i * 0.07, 0.16 + i * 0.02, 0.045 - i * 0.003, i % 2 ? "sine" : "triangle");
  });
  sparkle(t + 0.12, 0.12, 0.03);
  sparkle(t + 0.28, 0.14, 0.024);
}

function speakWord(text: string) {
  unlockSpeech();
  speakText(text, { lang: "en-US", force: true });
}

export function MatchSession({ cards }: { cards: PracticeCard[] }) {
  const { language, targetLanguage } = useLanguage();
  const previousIds = useRef<string[]>([]);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  // Seed once — do NOT rebuild when PracticeModeEntry soft-refreshes cards (felt like a self-reload).
  const initial = useMemo(() => buildRound(pickPool(cards)), []);
  const [words, setWords] = useState(initial.words);
  const [meanings, setMeanings] = useState(initial.meanings);
  const [total, setTotal] = useState(initial.total);
  const [selected, setSelected] = useState<Tile | null>(null);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [clearedIds, setClearedIds] = useState<string[]>([]);
  const [leavingIds, setLeavingIds] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [matchedCount, setMatchedCount] = useState(0);
  const winPlayed = useRef(false);
  const done = total > 0 && matchedCount >= total;

  const speechLang = targetLanguage === "en" ? "en-US" : targetLanguage;

  function prefetchWords(roundWords: Tile[]) {
    const texts = roundWords.map((w) => w.text).filter(Boolean);
    if (!texts.length) return;
    void prefetchSpeechQueue(texts, { lang: speechLang });
  }

  function applyRound(round: ReturnType<typeof buildRound>) {
    previousIds.current = round.ids;
    winPlayed.current = false;
    setWords(round.words);
    setMeanings(round.meanings);
    setTotal(round.total);
    setSelected(null);
    setWrongIds([]);
    setMatchedIds([]);
    setClearedIds([]);
    setLeavingIds([]);
    setMatchedCount(0);
    setLocked(false);
    prefetchWords(round.words);
  }

  useEffect(() => {
    prefetchWords(initial.words);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (done && total > 0 && !winPlayed.current) {
      winPlayed.current = true;
      playWin();
    }
  }, [done, total]);

  function restart() {
    applyRound(buildRound(pickPool(cardsRef.current, previousIds.current)));
  }

  function pick(tile: Tile) {
    if (
      locked ||
      leavingIds.includes(tile.id) ||
      matchedIds.includes(tile.id) ||
      clearedIds.includes(tile.id)
    ) {
      return;
    }

    if (selected?.id === tile.id) {
      setSelected(null);
      return;
    }

    if (selected && selected.side === tile.side) {
      if (tile.side === "word") speakWord(tile.text);
      else playSelect();
      setSelected(tile);
      setWrongIds([]);
      return;
    }

    if (!selected) {
      if (tile.side === "word") speakWord(tile.text);
      else playSelect();
      setSelected(tile);
      setWrongIds([]);
      return;
    }

    // Second pick — if it's the target-language word, speak it immediately.
    if (tile.side === "word") speakWord(tile.text);

    const a = selected;
    const b = tile;
    setLocked(true);

    if (a.cardId === b.cardId) {
      playCorrect();
      setMatchedIds([a.id, b.id]);
      setSelected(null);
      window.setTimeout(() => {
        setLeavingIds([a.id, b.id]);
        window.setTimeout(() => {
          // Keep slots so remaining tiles never resize.
          setClearedIds((ids) => [...ids, a.id, b.id]);
          setMatchedIds([]);
          setLeavingIds([]);
          setMatchedCount((value) => value + 1);
          setLocked(false);
        }, MATCH_FADE_MS);
      }, MATCH_HOLD_MS);
      return;
    }

    playWrong();
    setWrongIds([a.id, b.id]);
    window.setTimeout(() => {
      setWrongIds([]);
      setSelected(null);
      setLocked(false);
    }, WRONG_MS);
  }

  if (!total) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "practice")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">MATCH</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "addWordsFirst")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">{t(language, "addWordCta")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] max-w-md flex-col overflow-hidden">
      <header className="-mx-3 mb-1.5 flex shrink-0 items-center justify-between bg-white px-3 py-2.5 shadow-sm">
        <Link href="/practice" aria-label={t(language, "back")} className="text-[#555]">
          <ArrowLeft size={22} />
        </Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
            <Shuffle size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">MATCH</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      <div className="mb-1.5 flex shrink-0 items-center justify-between px-1 text-[13px] text-muted">
        <span>
          {language === "tr" ? "Eşleştir" : "Match"} · {matchedCount}/{total}
        </span>
        <button type="button" onClick={restart} className="font-medium text-accent">
          {language === "tr" ? "Yeni tur" : "New round"}
        </button>
      </div>

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="rounded-[20px] bg-white px-8 py-10 shadow-[0_10px_40px_rgba(15,23,42,0.08)]">
            <p className="text-[22px] font-bold text-[#333]">
              {language === "tr" ? "Hepsi eşleşti!" : "All matched!"}
            </p>
            <p className="mt-2 text-sm text-muted">
              {language === "tr"
                ? "Yeni turda başka son çalışılan kelimeler gelir."
                : "A new round pulls other recently studied words."}
            </p>
            <button type="button" onClick={restart} className="duo-btn mt-6 w-48">
              {language === "tr" ? "Tekrar oyna" : "Play again"}
            </button>
          </div>
          <Link href="/practice" className="mt-5 text-sm font-medium text-muted">
            {t(language, "practice")}
          </Link>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5 overflow-visible">
            <div
              className="grid min-h-0 flex-1 gap-2 overflow-visible"
              style={{ gridTemplateRows: `repeat(${total}, minmax(0, 1fr))` }}
            >
              {words.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  matched={matchedIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  cleared={clearedIds.includes(tile.id)}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
            <div
              className="grid min-h-0 flex-1 gap-2 overflow-visible"
              style={{ gridTemplateRows: `repeat(${total}, minmax(0, 1fr))` }}
            >
              {meanings.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  matched={matchedIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  cleared={clearedIds.includes(tile.id)}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
          </div>
          <p className="shrink-0 pb-1 pt-2 text-center text-[11px] text-[#9AA3AD]">
            {language === "tr"
              ? "Kelimeye dokun (seslenir), sonra anlamına."
              : "Tap a word (it speaks), then its meaning."}
          </p>
        </div>
      )}
    </div>
  );
}

function MatchTile({
  tile,
  selected,
  wrong,
  matched,
  leaving,
  cleared,
  onPick,
}: {
  tile: Tile;
  selected: boolean;
  wrong: boolean;
  matched: boolean;
  leaving: boolean;
  cleared: boolean;
  onPick: () => void;
}) {
  if (cleared) {
    return <div className="min-h-0 w-full" aria-hidden />;
  }

  const accent = tile.side === "word" ? TILE.wordAccent : TILE.meaningAccent;
  const highlighted = selected || matched;

  return (
    <button
      type="button"
      onClick={onPick}
      className={[
        "box-border relative flex min-h-0 w-full items-center rounded-[16px] border px-3.5 text-left text-[13px] font-semibold leading-snug will-change-transform",
        leaving || matched ? "overflow-visible" : "overflow-hidden",
        leaving
          ? "match-tile-leave"
          : wrong
            ? "animate-[shake_0.28s_ease-in-out] border-red-300 bg-red-50 text-red-700 transition-[transform,box-shadow] duration-150"
            : matched
              ? "match-tile-hit"
              : selected
                ? "z-[1] transition-[transform,box-shadow,background-color,border-color] duration-150"
                : "active:scale-[.985] transition-[transform,box-shadow,background-color,border-color] duration-150",
      ].join(" ")}
      style={
        wrong
          ? { boxShadow: "0 6px 16px rgba(239, 68, 68, 0.15)" }
          : matched
            ? {
                background: TILE.matchedBg,
                borderColor: TILE.matchedBorder,
                color: TILE.matchedText,
                boxShadow: TILE.matchedShadow,
              }
            : highlighted
              ? {
                  background: TILE.activeBg,
                  borderColor: TILE.activeBorder,
                  color: TILE.activeText,
                  boxShadow: TILE.activeShadow,
                }
              : {
                  background: TILE.idleBg,
                  borderColor: TILE.idleBorder,
                  color: TILE.idleText,
                  boxShadow: TILE.idleShadow,
                }
      }
    >
      <span
        className="absolute inset-y-2 left-1.5 w-[3px] rounded-full"
        style={{ background: matched ? TILE.matchedBorder : accent, opacity: matched || selected ? 1 : 0.85 }}
        aria-hidden
      />
      <span className="line-clamp-2 w-full pl-2.5 tracking-[-0.01em]">{tile.text}</span>
    </button>
  );
}
