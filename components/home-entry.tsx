"use client";

import { useEffect, useRef, useState } from "react";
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
    <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#F5F7FA] px-6">
      <div className="flex w-[min(72vw,240px)] flex-col items-center gap-[1.15rem] text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/cyllene-tech-wordmark.svg"
          alt="Cyllene Tech"
          width={240}
          height={110}
          decoding="async"
          className="h-auto w-full max-w-[240px] object-contain"
          style={{ aspectRatio: "1000 / 456" }}
        />
        <p
          className="m-0 w-full text-center text-[0.8125rem] font-medium uppercase text-[#8B95A1]"
          style={{ letterSpacing: "0.12em", paddingInlineStart: "0.12em" }}
        >
          {t(language, "loading")}
        </p>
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
export function HomeEntry({ active: _active = true }: { active?: boolean }) {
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
