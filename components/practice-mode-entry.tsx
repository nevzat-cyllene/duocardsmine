"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { PracticeMode } from "@/components/practice-mode";
import { prewarmLinkCluesFromCards } from "@/lib/link-clue-cache";
import {
  readPracticeCache,
  readPracticeCacheSync,
  writePracticeCache,
} from "@/lib/practice-cache";
import type { PracticeCard } from "@/lib/practice-types";
import { stopSpeech } from "@/lib/speech";

function PracticeSkeleton() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-w-md flex-col">
      <div className="-mx-3 mb-2 h-14 shrink-0 animate-pulse bg-white shadow-sm" />
      <div className="space-y-3 pt-2">
        <div className="flex items-start gap-2">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#E8ECF0]" />
          <div className="h-24 w-[82%] animate-pulse rounded-[16px] bg-white shadow-soft" />
        </div>
        <div className="space-y-2 pl-12">
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
        </div>
      </div>
    </div>
  );
}

/** Instant paint from cache after mount (seeded on home/practice/games), then soft-refresh from API. */
export function PracticeModeEntry({ mode }: { mode: string }) {
  // Always null on SSR + first client paint — reading localStorage in useState() caused hydration mismatch.
  const [cards, setCards] = useState<PracticeCard[] | null>(null);
  const [settled, setSettled] = useState(false);
  const { nativeLanguage, targetLanguage } = useLanguage();

  useEffect(() => {
    const stored = readPracticeCacheSync() || readPracticeCache();
    if (stored?.length) {
      setCards(stored);
      setSettled(true);
      if (mode === "link") {
        void prewarmLinkCluesFromCards(stored, targetLanguage || "en", nativeLanguage || "tr");
      }
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/practice/cards", { cache: "no-store" });
        if (!response.ok) throw new Error("cards");
        const data = (await response.json()) as { cards: PracticeCard[] };
        if (cancelled) return;
        const next = data.cards || [];
        writePracticeCache(next);
        // Keep a warm cache paint, but never keep cards the server no longer has
        // (My Cards delete used to leave ghosts in ORDER/MATCH/FILL).
        setCards((prev) => {
          if (!prev?.length) return next;
          const ids = new Set(next.map((card) => card.id));
          const kept = prev.filter((card) => ids.has(card.id));
          if (kept.length !== prev.length) return next;
          return prev;
        });
        if (mode === "link" && next.length) {
          void prewarmLinkCluesFromCards(next, targetLanguage || "en", nativeLanguage || "tr");
        }
      } catch {
        /* keep cache */
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();
    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [mode, nativeLanguage, targetLanguage]);

  if (cards?.length) {
    return <PracticeMode mode={mode} cards={cards} />;
  }
  if (!settled) return <PracticeSkeleton />;
  return <PracticeMode mode={mode} cards={cards || []} />;
}
