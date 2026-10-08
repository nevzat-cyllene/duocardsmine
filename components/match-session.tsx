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
/** Keep matched pair visible so the learner can read it. */
const MATCH_HOLD_MS = 980;
const MATCH_FADE_MS = 280;

type Tile = {
  id: string;
  cardId: string;
  text: string;
  side: "word" | "meaning";
};

type PairTone = {
  idleBg: string;
  idleBorder: string;
  idleText: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
  glow: string;
};

const PAIR_TONES: PairTone[] = [
  {
    idleBg: "#EAF4FF",
    idleBorder: "#B3D4FC",
    idleText: "#1E3A5F",
    activeBg: "#BBDEFB",
    activeBorder: "#1E88E5",
    activeText: "#0D47A1",
    glow: "rgba(30,136,229,0.35)",
  },
  {
    idleBg: "#E8F8EF",
    idleBorder: "#A5D6A7",
    idleText: "#1B4332",
    activeBg: "#C8E6C9",
    activeBorder: "#43A047",
    activeText: "#1B5E20",
    glow: "rgba(67,160,71,0.35)",
  },
  {
    idleBg: "#FFF6E8",
    idleBorder: "#FFCC80",
    idleText: "#5D4037",
    activeBg: "#FFE0B2",
    activeBorder: "#FB8C00",
    activeText: "#E65100",
    glow: "rgba(251,140,0,0.35)",
  },
  {
    idleBg: "#F7ECFB",
    idleBorder: "#CE93D8",
    idleText: "#4A148C",
    activeBg: "#E1BEE7",
    activeBorder: "#8E24AA",
    activeText: "#6A1B9A",
    glow: "rgba(142,36,170,0.35)",
  },
  {
    idleBg: "#E6F9FB",
    idleBorder: "#80DEEA",
    idleText: "#006064",
    activeBg: "#B2EBF2",
    activeBorder: "#00ACC1",
    activeText: "#006064",
    glow: "rgba(0,172,193,0.35)",
  },
  {
    idleBg: "#FFECF2",
    idleBorder: "#F48FB1",
    idleText: "#880E4F",
    activeBg: "#F8BBD0",
    activeBorder: "#E91E63",
    activeText: "#AD1457",
    glow: "rgba(233,30,99,0.35)",
  },
  {
    idleBg: "#EEF0FB",
    idleBorder: "#9FA8DA",
    idleText: "#1A237E",
    activeBg: "#C5CAE9",
    activeBorder: "#5C6BC0",
    activeText: "#283593",
    glow: "rgba(92,107,192,0.35)",
  },
];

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

/* ——— Punchier game SFX ——— */
let sharedCtx: AudioContext | null = null;

function audioCtx() {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function tone(
  freq: number,
  start: number,
  dur: number,
  gain = 0.08,
  type: OscillatorType = "sine",
) {
  const ctx = audioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.03);
}

/** Bright “ding-ding” — lively match confirm. */
function playCorrect() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(988, t, 0.07, 0.09, "square");
  tone(1319, t + 0.06, 0.1, 0.08, "sine");
  tone(1760, t + 0.14, 0.14, 0.07, "sine");
}

function playWrong() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(196, t, 0.09, 0.07, "sawtooth");
  tone(147, t + 0.08, 0.14, 0.055, "triangle");
}

function playWin() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(784, t, 0.08, 0.08, "square");
  tone(988, t + 0.09, 0.08, 0.08, "sine");
  tone(1175, t + 0.18, 0.09, 0.08, "sine");
  tone(1568, t + 0.28, 0.18, 0.09, "sine");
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
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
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
    setMatchedIds([]);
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
    if (locked || leavingIds.includes(tile.id) || matchedIds.includes(tile.id)) return;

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
      setMatchedIds([a.id, b.id]);
      setSelected(null);
      // Hold so the learner can read the pair, then pop away.
      window.setTimeout(() => {
        setLeavingIds([a.id, b.id]);
        window.setTimeout(() => {
          setWords((items) => items.filter((item) => item.cardId !== a.cardId));
          setMeanings((items) => items.filter((item) => item.cardId !== a.cardId));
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
            <div className="flex min-h-0 flex-col gap-2">
              {words.map((tile, index) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  idleTone={PAIR_TONES[index % PAIR_TONES.length]}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  matched={matchedIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  tone={activeTone}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
            <div className="flex min-h-0 flex-col gap-2">
              {meanings.map((tile, index) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  idleTone={PAIR_TONES[(index + 3) % PAIR_TONES.length]}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  matched={matchedIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  tone={activeTone}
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
  idleTone,
  selected,
  wrong,
  matched,
  leaving,
  tone,
  onPick,
}: {
  tile: Tile;
  idleTone: PairTone;
  selected: boolean;
  wrong: boolean;
  matched: boolean;
  leaving: boolean;
  tone: PairTone;
  onPick: () => void;
}) {
  const highlighted = selected || matched;

  return (
    <button
      type="button"
      onClick={onPick}
      className={[
        "box-border flex min-h-0 w-full flex-1 items-center rounded-[14px] border px-3 text-left text-[13px] font-semibold leading-snug transition-all duration-300",
        leaving
          ? "scale-90 opacity-0"
          : wrong
            ? "animate-[shake_0.35s_ease-in-out] border-red-400 bg-red-50 text-red-700"
            : matched
              ? "scale-[1.02]"
              : selected
                ? "scale-[1.015]"
                : "active:scale-[.985]",
      ].join(" ")}
      style={
        wrong
          ? undefined
          : highlighted
            ? {
                background: tone.activeBg,
                borderColor: tone.activeBorder,
                color: tone.activeText,
                boxShadow: `0 10px 24px ${tone.glow}`,
              }
            : {
                background: idleTone.idleBg,
                borderColor: idleTone.idleBorder,
                color: idleTone.idleText,
                boxShadow: "0 4px 14px rgba(15,23,42,0.08)",
              }
      }
    >
      <span className="line-clamp-2 w-full">{tile.text}</span>
    </button>
  );
}
