"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LearningSession, learnDeckClass } from "@/components/learning-session";
import { useLanguage } from "@/components/language-provider";
import { prioritizeLearnCard, takeFocusCard } from "@/lib/focus-card";
import { applyAgainOrderToLearnCards } from "@/lib/learn-again-order";
import { readLearnCache, readLearnCacheSync, writeLearnCache } from "@/lib/learn-cache";
import { DAILY_FIRE_GOAL } from "@/lib/streak";
import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";
import { stopSpeech } from "@/lib/speech";
import { reconcileLearnCards } from "@/lib/learn-reconcile";
import { shouldPreserveLearnQueue } from "@/lib/learn-nav";

const emptyStreak = { streakDays: 0, todayFires: 0, dailyGoal: DAILY_FIRE_GOAL, todayGoalMet: false };

export function LearnSkeleton() {
  // Mirror LearningSession chrome so the swap after mount doesn't jump.
  // Soft pulse on the deck — never a blank white full-screen wait.
  return (
    <div className={learnDeckClass}>
      <header className="flex shrink-0 items-center justify-between px-1 pb-1 pt-2">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#E8ECF0]" />
        <div className="h-9 w-8 animate-pulse rounded-b-[18px] rounded-t-[10px] bg-[#E8ECF0]" />
      </header>
      <div className="relative min-h-0 flex-1 px-1 pt-2">
        <div className="absolute inset-x-5 top-3 bottom-1 rotate-[2.2deg] rounded-[18px] bg-[#EEF2F6] shadow-[0_1px_4px_rgba(0,0,0,0.05)]" />
        <div className="absolute inset-x-3 top-2 bottom-0 -rotate-[1.6deg] rounded-[18px] bg-[#F3F6F9] shadow-[0_1px_6px_rgba(0,0,0,0.06)]" />
        <div className="relative flex h-full flex-col items-center justify-center rounded-[18px] border border-[#E8ECF0] bg-[#F8FAFC] shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
          <span className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0]">
            <span className="nav-progress-inline block h-full w-1/2 rounded-full bg-[#00AEEF]" />
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between px-2 pb-2 pt-2">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#ECEFF1]" />
        <div className="flex gap-4">
          <div className="h-12 w-12 animate-pulse rounded-full border border-[#E2E8F0] bg-[#F8FAFC]" />
          <div className="h-12 w-12 animate-pulse rounded-full border border-[#E2E8F0] bg-[#F8FAFC]" />
        </div>
        <div className="h-12 w-12 animate-pulse rounded-full border border-[#E2E8F0] bg-[#F8FAFC]" />
      </div>
    </div>
  );
}

function withFocus(queue: LearnCard[], focusId: string | null, focusCard: LearnCard | null) {
  const ordered = applyAgainOrderToLearnCards(queue);
  if (focusCard) return prioritizeLearnCard(ordered, focusCard);
  if (!focusId) return ordered;
  const hit = ordered.find((card) => card.id === focusId);
  if (!hit) return ordered;
  return prioritizeLearnCard(ordered, hit);
}

/**
 * Renders the session from the client cache after mount (filled by the home page),
 * then refreshes from the API for the active study language.
 *
 * First paint must match SSR: never read localStorage / focus storage in useState init.
 * useLayoutEffect seeds from cache before the browser paints — no skeleton flash on
 * "Öğrenmeye başla" when home already warmed the queue.
 */
export function LearningSessionEntry({ shellActive = true }: { shellActive?: boolean }) {
  const searchParams = useSearchParams();
  const { targetLanguage, language } = useLanguage();
  const study = (targetLanguage || "en").toLowerCase();
  const focusId = searchParams.get("card");

  const [focusCard, setFocusCard] = useState<LearnCard | null>(null);
  const [payload, setPayload] = useState<LearnQueuePayload | null>(null);
  const [settled, setSettled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const interacted = useRef(false);
  const focusRef = useRef<LearnCard | null>(null);
  const seededKey = useRef<string | null>(null);

  useLayoutEffect(() => {
    // Hiding the panel must not rebuild the deck. Coming back continues the same cards.
    if (!shellActive) return;
    const key = `${study}:${focusId || ""}`;
    if (seededKey.current === key) return;
    seededKey.current = key;
    interacted.current = false;
    const focused = focusId ? takeFocusCard(focusId) : null;
    focusRef.current = focused;
    setFocusCard(focused);

    const stored = readLearnCacheSync(study) || readLearnCache(study);
    if (stored) {
      const queue = reconcileLearnCards(withFocus(stored.queue, focusId, focused), study, stored.userId, Date.now(), focusId);
      if (shouldPreserveLearnQueue(stored.resume, queue.length)) interacted.current = true;
      setPayload({
        ...stored,
        queue,
      });
      setSettled(true);
    } else if (focused) {
      setPayload(null);
      setSettled(true);
    } else {
      setPayload(null);
      setSettled(false);
    }
  }, [focusId, study, shellActive]);

  useEffect(() => {
    if (!shellActive) return;
    setFailed(false);
    let cancelled = false;
    const focused = focusRef.current;
    void (async () => {
      try {
        const response = await fetch(
          `/api/learn/queue?lang=${encodeURIComponent(study)}`,
          { cache: "no-store", signal: AbortSignal.timeout(12000) },
        );
        if (!response.ok) throw new Error("queue");
        const fresh = (await response.json()) as LearnQueuePayload;
        if (cancelled) return;
        const queued = reconcileLearnCards(withFocus(fresh.queue, focusId, focused), study, fresh.userId, Date.now(), focusId);
        if (interacted.current) {
          setPayload((current) => current ? { ...current, streakStats: fresh.streakStats, userId: fresh.userId || current.userId } : current);
        } else {
          writeLearnCache({ ...fresh, queue: queued, studyLanguage: study });
          setPayload({ ...fresh, queue: queued, studyLanguage: study });
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();
    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [focusId, study, shellActive, retry]);

  const cards = useMemo(() => payload?.queue || [], [payload]);
  const startedEmpty = !payload || cards.length === 0;

  // Focus card (just-saved / My Cards) paints immediately — never wait on queue API.
  if (!payload && focusCard) {
    return (
      <LearningSession
        initialCards={[focusCard]}
        initialStreak={emptyStreak}
        queueStartedEmpty={false}
        shellActive={shellActive}
        pinnedCardId={focusId}
        onInteract={() => {
          interacted.current = true;
        }}
      />
    );
  }

  if (!payload) {
    if (!settled) return <LearnSkeleton />;
    if (failed) return <div className="app-card mt-8 p-6 text-center"><p role="alert">{language === "tr" ? "Kartlar yüklenemedi. İlerlemen korunuyor." : "Cards could not be loaded. Your progress is preserved."}</p><button type="button" className="tap-target mt-4 border border-border" onClick={() => setRetry((n) => n + 1)}>{language === "tr" ? "Tekrar dene" : "Retry"}</button></div>;
    return (
      <LearningSession
        initialCards={[]}
        initialStreak={emptyStreak}
        queueStartedEmpty
        initialNewRemaining={null}
        shellActive={shellActive}
      />
    );
  }

  return (
    <LearningSession
      initialCards={cards}
      userId={payload.userId}
      initialStreak={payload.streakStats}
      queueStartedEmpty={startedEmpty && cards.length === 0}
      initialNewRemaining={typeof payload.newRemaining === "number" ? payload.newRemaining : null}
      shellActive={shellActive}
      pinnedCardId={focusId}
      onInteract={() => {
        interacted.current = true;
      }}
    />
  );
}
