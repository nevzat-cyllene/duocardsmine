"use client";

import { useEffect, useState } from "react";
import { PracticeMode } from "@/components/practice-mode";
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

/** Instant paint from cache (seeded on home/practice/games), then soft-refresh from API. */
export function PracticeModeEntry({ mode }: { mode: string }) {
  const [cards, setCards] = useState<PracticeCard[] | null>(() => {
    return readPracticeCacheSync() || readPracticeCache();
  });
  const [settled, setSettled] = useState(() => Boolean(readPracticeCacheSync()?.length || readPracticeCache()?.length));

  useEffect(() => {
    if (!cards?.length) {
      const stored = readPracticeCacheSync() || readPracticeCache();
      if (stored?.length) {
        setCards(stored);
        setSettled(true);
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
        // Only swap if empty → filled. Avoid remounting Match/Fill mid-round.
        setCards((prev) => (prev && prev.length > 0 ? prev : next));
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
  }, []);

  // Cache hit → never show skeleton (paint Fill/Match immediately).
  if (cards?.length) {
    return <PracticeMode mode={mode} cards={cards} />;
  }
  if (!settled) return <PracticeSkeleton />;
  return <PracticeMode mode={mode} cards={cards || []} />;
}
