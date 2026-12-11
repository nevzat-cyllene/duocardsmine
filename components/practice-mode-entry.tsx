"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { PracticeMode } from "@/components/practice-mode";
import { refreshPracticeCards } from "@/lib/practice-cards-client";
import {
  hasFreshPracticeCache,
  readPracticeCache,
  readPracticeCacheSync,
  restorePracticeCache,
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

/** Paint the complete active-language cache immediately and refresh it after it ages out. */
export function PracticeModeEntry({ mode }: { mode: string }) {
  // Always null on SSR + first client paint — reading localStorage in useState() caused hydration mismatch.
  const [cards, setCards] = useState<PracticeCard[] | null>(null);
  const [settled, setSettled] = useState(false);
  const { targetLanguage } = useLanguage();

  useEffect(() => {
    const studyLanguage = targetLanguage || "en";
    const stored = readPracticeCacheSync() || readPracticeCache();
    if (stored?.length) {
      setCards(stored);
      setSettled(true);
    }
    let cancelled = false;
    if (stored?.length && hasFreshPracticeCache(60_000, studyLanguage)) {
      return () => {
        cancelled = true;
        stopSpeech();
      };
    }
    void (async () => {
      try {
        if (!stored?.length) {
          const persisted = await restorePracticeCache(studyLanguage);
          if (cancelled) return;
          if (persisted?.length) {
            setCards(persisted);
            setSettled(true);
            if (hasFreshPracticeCache(60_000, studyLanguage)) return;
          }
        }
        const next = await refreshPracticeCards(studyLanguage);
        if (cancelled) return;
        // A stale warm cache remains visible while this refresh checks deletions.
        setCards(next);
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
  }, [mode, targetLanguage]);

  if (cards?.length) {
    return <PracticeMode mode={mode} cards={cards} />;
  }
  if (!settled) return <PracticeSkeleton />;
  return <PracticeMode mode={mode} cards={cards || []} />;
}
