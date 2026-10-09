"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Settings, Shuffle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet, softShuffle } from "@/lib/practice-priority";

/** Fit 7 pairs on one screen. */
const PAIR_COUNT = 7;
/** Brief hold so the pair is readable — keep the game snappy. */
const MATCH_HOLD_MS = 280;
const MATCH_FADE_MS = 140;
const WRONG_MS = 260;

type Tile = {
  id: string;
  cardId: string;
  text: string;
  side: "word" | "meaning";
};

/** One shared look for every idle tile. */
const TILE = {
  idleBg: "#EAF4FF",
  idleBorder: "#B3D4FC",
  idleText: "#1E3A5F",
  activeBg: "#BBDEFB",
  activeBorder: "#1E88E5",
  activeText: "#0D47A1",
  glow: "rgba(30,136,229,0.32)",
  matchedBg: "#C8E6C9",
  matchedBorder: "#43A047",
  matchedText: "#1B5E20",
  matchedGlow: "rgba(67,160,71,0.28)",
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

/** Soft tonal note with gentle attack + short delay “space”. */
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

/** Tiny filtered noise burst — “pop” texture. */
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

/** Warm major lift — satisfying match. */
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

export function MatchSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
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
  }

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
      setSelected(tile);
      setWrongIds([]);
      return;
    }

    if (!selected) {
      playSelect();
      setSelected(tile);
      setWrongIds([]);
      return;
    }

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
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5">
            <div
              className="grid min-h-0 flex-1 gap-2"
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
              className="grid min-h-0 flex-1 gap-2"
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
              ? "Kelimeye dokun, sonra anlamına."
              : "Tap a word, then its meaning."}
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

  const highlighted = selected || matched;

  return (
    <button
      type="button"
      onClick={onPick}
      className={[
        "box-border flex min-h-0 w-full items-center rounded-[14px] border px-3 text-left text-[13px] font-semibold leading-snug transition-[transform,opacity,box-shadow] duration-150",
        leaving
          ? "pointer-events-none scale-[0.96] opacity-0"
          : wrong
            ? "animate-[shake_0.28s_ease-in-out] border-red-400 bg-red-50 text-red-700"
            : matched
              ? "scale-[1.01]"
              : selected
                ? "scale-[1.01]"
                : "active:scale-[.985]",
      ].join(" ")}
      style={
        wrong
          ? undefined
          : matched
            ? {
                background: TILE.matchedBg,
                borderColor: TILE.matchedBorder,
                color: TILE.matchedText,
                boxShadow: `0 8px 18px ${TILE.matchedGlow}`,
              }
            : highlighted
              ? {
                  background: TILE.activeBg,
                  borderColor: TILE.activeBorder,
                  color: TILE.activeText,
                  boxShadow: `0 8px 18px ${TILE.glow}`,
                }
              : {
                  background: TILE.idleBg,
                  borderColor: TILE.idleBorder,
                  color: TILE.idleText,
                  boxShadow: "0 3px 12px rgba(15,23,42,0.07)",
                }
      }
    >
      <span className="line-clamp-2 w-full">{tile.text}</span>
    </button>
  );
}
