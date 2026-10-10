"use client";

import { useEffect, useRef, useState } from "react";
import { AutoImportDuo } from "@/components/auto-import-duo";
import { DashboardView } from "@/components/dashboard-view";
import { LearnQueuePrefetch } from "@/components/learn-queue-prefetch";
import { readHomeCache, readHomeCacheSync, writeHomeCache } from "@/lib/home-cache";
import { emptyHomePayload } from "@/lib/home-data";
import type { HomePayload } from "@/lib/home-types";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";

function HomeSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-7 w-40 animate-pulse rounded bg-[#E8ECF0]" />
      <div className="h-10 animate-pulse rounded-full bg-[#E8ECF0]" />
      <div className="h-56 animate-pulse rounded-[20px] bg-white shadow-soft" />
      <div className="mx-auto h-12 w-[92%] max-w-md animate-pulse rounded-full bg-[#E8ECF0]" />
      <div className="h-40 animate-pulse rounded-[20px] bg-white shadow-soft" />
    </div>
  );
}

function seedCaches(payload: HomePayload) {
  writeHomeCache(payload);
  writeLearnCache(payload.learn);
  if (payload.practiceCards.length) writePracticeCache(payload.practiceCards);
}

/**
 * Stays mounted in AppShell so Practice → Learning is a CSS show, not a remount.
 * Fetches once while mounted — never re-hits /api/home on every tab focus (that lagged Learning).
 */
export function HomeEntry({ active: _active = true }: { active?: boolean }) {
  const [payload, setPayload] = useState<HomePayload | null>(() => readHomeCacheSync() || readHomeCache());
  const [settled, setSettled] = useState(Boolean(readHomeCacheSync() || readHomeCache()));
  const shownRef = useRef(Boolean(payload));
  const fetchedOnce = useRef(false);

  useEffect(() => {
    if (fetchedOnce.current) return;
    fetchedOnce.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/home", { cache: "no-store" });
        if (!response.ok) throw new Error("home");
        const fresh = (await response.json()) as HomePayload;
        if (cancelled) return;
        seedCaches(fresh);
        setPayload(fresh);
        shownRef.current = true;
      } catch {
        if (!shownRef.current) setPayload(emptyHomePayload());
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!payload) {
    // Same canvas color as the app — never a white void while warming.
    if (!settled) {
      return (
        <div className="min-h-[70vh] bg-[#F5F7FA]">
          <HomeSkeleton />
        </div>
      );
    }
    const empty = emptyHomePayload();
    return (
      <>
        <AutoImportDuo />
        <DashboardView
          cards={empty.cards}
          streakStats={empty.streakStats}
          activityStats={empty.activityStats}
        />
      </>
    );
  }

  return (
    <>
      <AutoImportDuo />
      <LearnQueuePrefetch payload={payload.learn} practiceCards={payload.practiceCards} />
      <DashboardView
        cards={payload.cards}
        streakStats={payload.streakStats}
        activityStats={payload.activityStats}
      />
    </>
  );
}
