"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Settings, Shuffle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";

type Tile = {
  id: string;
  cardId: string;
  text: string;
  side: "word" | "meaning";
};

function shuffle<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function buildRound(cards: PracticeCard[]) {
  const pool = cards
    .filter((card) => card.target.trim() && (card.translation || "").trim())
    .slice(0, 6);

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
  };
}

export function MatchSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const seed = useMemo(() => buildRound(cards), [cards]);
  const [words, setWords] = useState(seed.words);
  const [meanings, setMeanings] = useState(seed.meanings);
  const [selected, setSelected] = useState<Tile | null>(null);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [leavingIds, setLeavingIds] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [matchedCount, setMatchedCount] = useState(0);
  const total = seed.total;
  const done = total > 0 && words.length === 0 && meanings.length === 0;

  useEffect(() => {
    const next = buildRound(cards);
    setWords(next.words);
    setMeanings(next.meanings);
    setSelected(null);
    setWrongIds([]);
    setLeavingIds([]);
    setMatchedCount(0);
    setLocked(false);
  }, [cards]);

  function restart() {
    const next = buildRound(cards);
    setWords(next.words);
    setMeanings(next.meanings);
    setSelected(null);
    setWrongIds([]);
    setLeavingIds([]);
    setMatchedCount(0);
    setLocked(false);
  }

  function pick(tile: Tile) {
    if (locked || leavingIds.includes(tile.id)) return;

    // Same tile again → deselect
    if (selected?.id === tile.id) {
      setSelected(null);
      return;
    }

    // Same column → switch selection
    if (selected && selected.side === tile.side) {
      setSelected(tile);
      setWrongIds([]);
      return;
    }

    if (!selected) {
      setSelected(tile);
      setWrongIds([]);
      return;
    }

    const a = selected;
    const b = tile;
    setLocked(true);

    if (a.cardId === b.cardId) {
      // Correct — flash then remove both from the board
      setLeavingIds([a.id, b.id]);
      setSelected(null);
      window.setTimeout(() => {
        setWords((items) => items.filter((item) => item.cardId !== a.cardId));
        setMeanings((items) => items.filter((item) => item.cardId !== a.cardId));
        setLeavingIds([]);
        setMatchedCount((value) => value + 1);
        setLocked(false);
      }, 320);
      return;
    }

    // Wrong — brief red shake, then clear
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
          {language === "tr" ? "Karıştır" : "Shuffle"}
        </button>
      </div>

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-[20px] font-bold text-[#333]">
            {language === "tr" ? "Hepsi eşleşti!" : "All matched!"}
          </p>
          <p className="mt-2 text-sm text-muted">
            {language === "tr" ? "Yeni bir tur için karıştır." : "Shuffle for another round."}
          </p>
          <button type="button" onClick={restart} className="duo-btn mt-6 w-48">
            {language === "tr" ? "Tekrar oyna" : "Play again"}
          </button>
          <Link href="/practice" className="mt-4 text-sm font-medium text-muted">
            {t(language, "practice")}
          </Link>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="grid grid-cols-2 gap-3 pb-4">
            {/* Left: target words (shuffled) */}
            <div className="flex flex-col gap-2.5">
              {words.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
            {/* Right: meanings (independently shuffled) */}
            <div className="flex flex-col gap-2.5">
              {meanings.map((tile) => (
                <MatchTile
                  key={tile.id}
                  tile={tile}
                  selected={selected?.id === tile.id}
                  wrong={wrongIds.includes(tile.id)}
                  leaving={leavingIds.includes(tile.id)}
                  onPick={() => pick(tile)}
                />
              ))}
            </div>
          </div>
          <p className="pb-2 text-center text-[12px] text-[#9AA3AD]">
            {language === "tr"
              ? "Bir kelimeye, sonra anlamına dokun."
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
  onPick,
}: {
  tile: Tile;
  selected: boolean;
  wrong: boolean;
  leaving: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={[
        "min-h-[3.4rem] w-full rounded-[16px] border px-3 py-3 text-left text-[15px] font-medium leading-snug shadow-sm transition-all duration-200",
        leaving
          ? "scale-95 border-transparent bg-[#C8E6C9] text-[#1B5E20] opacity-0"
          : wrong
            ? "animate-[shake_0.35s_ease-in-out] border-red-300 bg-red-50 text-red-700"
            : selected
              ? "border-[#29B6F6] bg-[#E1F5FE] text-[#0277BD] shadow-[0_0_0_3px_rgba(41,182,246,0.25)]"
              : "border-[#E2E8F0] bg-white text-[#333] active:scale-[.98]",
      ].join(" ")}
    >
      {tile.text}
    </button>
  );
}
