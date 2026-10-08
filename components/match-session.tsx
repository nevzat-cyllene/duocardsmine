"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Settings, Shuffle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";

/** DuoCards-style: 8 word↔meaning pairs when possible. */
const PAIR_COUNT = 8;

type Tile = {
  id: string;
  cardId: string;
  text: string;
  side: "word" | "meaning";
};

type PairTone = {
  bg: string;
  border: string;
  text: string;
  soft: string;
};

const PAIR_TONES: PairTone[] = [
  { bg: "#E3F2FD", border: "#42A5F5", text: "#1565C0", soft: "rgba(66,165,245,0.28)" },
  { bg: "#E8F5E9", border: "#66BB6A", text: "#2E7D32", soft: "rgba(102,187,106,0.28)" },
  { bg: "#FFF3E0", border: "#FFA726", text: "#EF6C00", soft: "rgba(255,167,38,0.28)" },
  { bg: "#F3E5F5", border: "#AB47BC", text: "#6A1B9A", soft: "rgba(171,71,188,0.28)" },
  { bg: "#E0F7FA", border: "#26C6DA", text: "#00838F", soft: "rgba(38,198,218,0.28)" },
  { bg: "#FCE4EC", border: "#EC407A", text: "#AD1457", soft: "rgba(236,64,122,0.28)" },
  { bg: "#EDE7F6", border: "#7E57C2", text: "#4527A0", soft: "rgba(126,87,194,0.28)" },
  { bg: "#E8EAF6", border: "#5C6BC0", text: "#283593", soft: "rgba(92,107,192,0.28)" },
];

function shuffle<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function ts(value?: string | null) {
  if (!value) return 0;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : 0;
}

/** Prefer last-studied cards, then recently updated, then newest. */
function rankForMatch(cards: PracticeCard[]) {
  return [...cards]
    .filter((card) => card.target.trim() && (card.translation || "").trim())
    .sort((a, b) => {
      const reviewDiff = ts(b.last_reviewed_at) - ts(a.last_reviewed_at);
      if (reviewDiff) return reviewDiff;
      const updatedDiff = ts(b.updated_at) - ts(a.updated_at);
      if (updatedDiff) return updatedDiff;
      return ts(b.created_at) - ts(a.created_at);
    });
}

/**
 * Pick a round from recent study words.
 * On restart, avoid the previous set when the deck is large enough.
 */
function pickPool(cards: PracticeCard[], excludeIds: string[] = []) {
  const ranked = rankForMatch(cards);
  if (!ranked.length) return [] as PracticeCard[];

  const exclude = new Set(excludeIds);
  const fresh = ranked.filter((card) => !exclude.has(card.id));
  const recycled = ranked.filter((card) => exclude.has(card.id));
  const ordered = fresh.length >= Math.min(PAIR_COUNT, ranked.length)
    ? fresh
    : [...fresh, ...recycled];

  // Soft shuffle inside the top band so restarts feel fresh but still "recent".
  const band = ordered.slice(0, Math.min(Math.max(PAIR_COUNT * 2, PAIR_COUNT), ordered.length));
  return shuffle(band).slice(0, Math.min(PAIR_COUNT, band.length));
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
    words: shuffle(words),
    meanings: shuffle(meanings),
    total: pool.length,
    ids: pool.map((card) => card.id),
  };
}

/* ——— Soft game SFX (Web Audio, no assets) ——— */
let sharedCtx: AudioContext | null = null;

function audioCtx() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function beep(freq: number, start: number, dur: number, gain = 0.05, type: OscillatorType = "sine") {
  const ctx = audioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function playCorrect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  beep(523.25, t, 0.09, 0.045);
  beep(659.25, t + 0.08, 0.12, 0.04);
}

function playWrong() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  beep(220, t, 0.14, 0.035, "triangle");
}

function playWin() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  beep(523.25, t, 0.1, 0.04);
  beep(659.25, t + 0.1, 0.1, 0.04);
  beep(783.99, t + 0.2, 0.16, 0.045);
}

export function MatchSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const previousIds = useRef<string[]>([]);
  const initial = useMemo(() => buildRound(pickPool(cards)), [cards]);
  const [words, setWords] = useState(initial.words);
  const [meanings, setMeanings] = useState(initial.meanings);
  const [total, setTotal] = useState(initial.total);
  const [selected, setSelected] = useState<Tile | null>(null);
  const [activeTone, setActiveTone] = useState<PairTone>(PAIR_TONES[0]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [leavingIds, setLeavingIds] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [matchedCount, setMatchedCount] = useState(0);
  const done = total > 0 && words.length === 0 && meanings.length === 0;

  function applyRound(round: ReturnType<typeof buildRound>) {
    previousIds.current = round.ids;
    setWords(round.words);
    setMeanings(round.meanings);
    setTotal(round.total);
    setSelected(null);
    setWrongIds([]);
    setLeavingIds([]);
    setMatchedCount(0);
    setLocked(false);
    setActiveTone(PAIR_TONES[0]);
  }

  useEffect(() => {
    applyRound(buildRound(pickPool(cards)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  useEffect(() => {
    if (done && total > 0) playWin();
  }, [done, total]);

  function restart() {
    applyRound(buildRound(pickPool(cards, previousIds.current)));
  }

  function pick(tile: Tile) {
    if (locked || leavingIds.includes(tile.id)) return;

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
      setSelected(tile);
      setActiveTone(PAIR_TONES[matchedCount % PAIR_TONES.length]);
      setWrongIds([]);
      return;
    }

    const a = selected;
    const b = tile;
    setLocked(true);

    if (a.cardId === b.cardId) {
      playCorrect();
      setLeavingIds([a.id, b.id]);
      setSelected(null);
      window.setTimeout(() => {
        setWords((items) => items.filter((item) => item.cardId !== a.cardId));
        setMeanings((items) => items.filter((item) => item.cardId !== a.cardId));
        setLeavingIds([]);
        setMatchedCount((value) => value + 1);
        setLocked(false);
      }, 380);
      return;
    }

    playWrong();
    setWrongIds([a.id, b.id]);
    window.setTimeout(() => {
      setWrongIds([]);
      setSelected(null);
      setLocked(false);
    }, 420);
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
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] max-w-md flex-col">
      <header className="-mx-3 mb-2 flex shrink-0 items-center justify-between bg-white px-3 py-3 shadow-sm">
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

      <div className="mb-3 flex shrink-0 items-center justify-between px-1 text-[13px] text-muted">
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
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="grid grid-cols-2 gap-3 pb-3">
            <div className="flex flex-col gap-2.5">
              {words.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  tone={activeTone}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
            <div className="flex flex-col gap-2.5">
              {meanings.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  tone={activeTone}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
          </div>
          <p className="pb-3 text-center text-[12px] text-[#9AA3AD]">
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
  leaving,
  tone,
  onPick,
}: {
  tile: Tile;
  selected: boolean;
  wrong: boolean;
  leaving: boolean;
  tone: PairTone;
  onPick: () => void;
}) {
  const highlighted = selected || leaving;

  return (
    <button
      type="button"
      onClick={onPick}
      className={[
        "box-border flex h-[4.35rem] w-full items-center rounded-[16px] border px-3.5 text-left text-[14px] font-semibold leading-snug transition-all duration-200",
        "shadow-[0_6px_18px_rgba(15,23,42,0.07)]",
        leaving
          ? "scale-[0.96] opacity-0"
          : wrong
            ? "animate-[shake_0.35s_ease-in-out] border-red-300 bg-red-50 text-red-700 shadow-[0_6px_18px_rgba(239,68,68,0.12)]"
            : highlighted
              ? "shadow-[0_8px_22px_rgba(15,23,42,0.12)]"
              : "border-[#E8EDF2] bg-white text-[#2D3748] active:scale-[.985]",
      ].join(" ")}
      style={
        highlighted && !wrong
          ? {
              background: tone.bg,
              borderColor: tone.border,
              color: tone.text,
              boxShadow: `0 8px 22px ${tone.soft}`,
            }
          : undefined
      }
    >
      <span className="line-clamp-2 w-full">{tile.text}</span>
    </button>
  );
}
