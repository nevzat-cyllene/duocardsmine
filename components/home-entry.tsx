"use client";

import { useEffect, useRef, useState } from "react";
import { AppLogo } from "@/components/app-logo";
import { AutoImportDuo } from "@/components/auto-import-duo";
import { DashboardView } from "@/components/dashboard-view";
import { LearnQueuePrefetch } from "@/components/learn-queue-prefetch";
import { useLanguage } from "@/components/language-provider";
import { readHomeCache, readHomeCacheSync } from "@/lib/home-cache";
import { emptyHomePayload } from "@/lib/home-data";
import type { HomePayload } from "@/lib/home-types";
import { warmHomeFromApi } from "@/lib/home-warm";
import { t } from "@/lib/i18n";

function HomeBrandedFallback() {
  const { language } = useLanguage();
  return (
    <div className="flex min-h-[calc(100dvh-7.5rem)] w-full items-center justify-center bg-[#F5F7FA] px-4">
      <div className="flex items-start gap-1">
        <AppLogo size={56} className="-mr-1 h-14 w-14 max-w-none shrink-0" />
        <div className="flex flex-col items-center">
          <span className="flex h-14 items-center text-[30px] font-semibold leading-none tracking-wide text-[#1A1A1A]">
            Cyllene<span className="text-[#1565C0]">Cards</span>
          </span>
          <p className="m-0 -mt-1.5 text-center text-[28px] leading-none text-muted" aria-live="polite">
            <span className="loading-cue-word">{t(language, "loading").replace(/[.…]+$/u, "")}</span>
            <span className="loading-cue-dots" aria-hidden="true">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Stays mounted in AppShell so Practice → Learning is a CSS show, not a remount.
 * Refetches when the study language changes so KU/TR queues never cross-contaminate.
 *
 * First paint must match SSR: never read localStorage during useState init
 * (that caused hydration mismatch vs HomeBrandedFallback).
 */
export function HomeEntry({ active = true }: { active?: boolean }) {
  const { targetLanguage } = useLanguage();
  const study = (targetLanguage || "en").toLowerCase();
  const [payload, setPayload] = useState<HomePayload | null>(null);
  const [settled, setSettled] = useState(false);
  const shownRef = useRef(false);
  const lastStudy = useRef(study);

  useEffect(() => {
    let cancelled = false;
    const studyChanged = lastStudy.current !== study;
    lastStudy.current = study;

    const cached = readHomeCacheSync(study) || readHomeCache(study);
    if (cached) {
      setPayload(cached);
      shownRef.current = true;
      setSettled(true);
    } else if (studyChanged) {
      setPayload(null);
      shownRef.current = false;
      setSettled(false);
    }

    void (async () => {
      try {
        const ok = await warmHomeFromApi(study);
        if (cancelled) return;
        if (ok) {
          const fresh = readHomeCacheSync(study) || readHomeCache(study);
          if (fresh) {
            setPayload(fresh);
            shownRef.current = true;
          }
        } else if (!shownRef.current) {
          setPayload(emptyHomePayload());
        }
      } catch {
        if (!shownRef.current) setPayload(emptyHomePayload());
      } finally {
        if (!cancelled) setSettled(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [study]);

  // Keep-alive: re-read cache when Home becomes visible again (after add-card seed).
  useEffect(() => {
    if (!active) return;
    const cached = readHomeCacheSync(study) || readHomeCache(study);
    if (cached) {
      setPayload(cached);
      shownRef.current = true;
      setSettled(true);
    }
  }, [active, study]);

  // Live updates from seedAfterSave / warm merge while Home stays mounted.
  useEffect(() => {
    function onHomeCache(event: Event) {
      const detail = (event as CustomEvent<HomePayload>).detail;
      if (!detail || !Array.isArray(detail.cards)) return;
      const got = (detail.studyLanguage || "").toLowerCase();
      if (got && got !== study) return;
      setPayload(detail);
      shownRef.current = true;
      setSettled(true);
    }
    window.addEventListener("duocards:home-cache", onHomeCache);
    return () => window.removeEventListener("duocards:home-cache", onHomeCache);
  }, [study]);

  if (!payload) {
    if (!settled) return <HomeBrandedFallback />;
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
