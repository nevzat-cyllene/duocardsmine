"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LearningSession } from "@/components/learning-session";
import { prioritizeLearnCard, takeFocusCard } from "@/lib/focus-card";
import { readLearnCache, readLearnCacheSync, writeLearnCache } from "@/lib/learn-cache";
import { DAILY_FIRE_GOAL } from "@/lib/streak";
import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";

const emptyStreak = { streakDays: 0, todayFires: 0, dailyGoal: DAILY_FIRE_GOAL, todayGoalMet: false };

function LearnSkeleton() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-1.5rem)] max-w-[420px] flex-col bg-[#F5F7FA] -mx-3 px-3 sm:-mx-4 sm:px-4">
      <div className="flex items-center justify-between px-1 pb-1 pt-2">
        <div className="h-10 w-10" />
        <div className="h-9 w-8 animate-pulse rounded-b-[18px] rounded-t-[10px] bg-[#E8ECF0]" />
      </div>
      <div className="relative min-h-0 flex-1 px-1 pt-2">
        <div className="absolute inset-x-5 top-3 bottom-1 rotate-[2.2deg] rounded-[18px] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]" />
        <div className="absolute inset-x-3 top-2 bottom-0 -rotate-[1.6deg] rounded-[18px] bg-white shadow-[0_1px_6px_rgba(0,0,0,0.07)]" />
        <div className="relative h-full rounded-[18px] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.08)]" />
      </div>
      <div className="flex shrink-0 items-center justify-between px-2 pb-2 pt-2">
        <div className="h-10 w-10 rounded-full bg-[#ECEFF1]" />
        <div className="flex gap-4">
          <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
          <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
        </div>
        <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
      </div>
    </div>
  );
}

function withFocus(queue: LearnCard[], focusId: string | null, focusCard: LearnCard | null) {
  if (focusCard) return prioritizeLearnCard(queue, focusCard);
  if (!focusId) return queue;
  const hit = queue.find((card) => card.id === focusId);
  if (!hit) return queue;
  return prioritizeLearnCard(queue, hit);
}

/**
 * Renders the session from the client cache immediately (filled by the home page),
 * then refreshes from the API in the background. Fresh data is only applied while
 * the learner has not touched the current card yet.
 *
 * `?card=id` (from My Cards) opens that card first so you can study it immediately.
 */
export function LearningSessionEntry() {
  const searchParams = useSearchParams();
  const focusId = searchParams.get("card");
  const [focusCard] = useState<LearnCard | null>(() =>
    focusId ? takeFocusCard(focusId) : null,
  );

  const [payload, setPayload] = useState<LearnQueuePayload | null>(() => {
    const cached = readLearnCacheSync() || null;
    if (!cached) return null;
    return {
      ...cached,
      queue: withFocus(cached.queue, focusId, focusCard),
    };
  });
  const [settled, setSettled] = useState(false);
  const interacted = useRef(false);

  useEffect(() => {
    if (!readLearnCacheSync()) {
      const stored = readLearnCache();
      if (stored) {
        setPayload({
          ...stored,
          queue: withFocus(stored.queue, focusId, focusCard),
        });
      }
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/learn/queue", { cache: "no-store" });
        if (!response.ok) throw new Error("queue");
        const fresh = (await response.json()) as LearnQueuePayload;
        if (cancelled) return;
        const queued = withFocus(fresh.queue, focusId, focusCard);
        writeLearnCache({ ...fresh, queue: queued });
        if (!interacted.current) setPayload({ ...fresh, queue: queued });
      } catch {
        /* keep whatever the cache had */
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [focusId, focusCard]);

  const cards = useMemo(() => payload?.queue || [], [payload]);

  if (!payload) {
    if (!settled) return <LearnSkeleton />;
    const focusOnly = focusCard ? [focusCard] : [];
    return <LearningSession initialCards={focusOnly} initialStreak={emptyStreak} />;
  }

  return (
    <LearningSession
      initialCards={cards}
      initialStreak={payload.streakStats}
      onInteract={() => {
        interacted.current = true;
      }}
    />
  );
}
