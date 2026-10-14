"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ListOrdered, Shuffle, Type } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { readFillStats, type FillStats } from "@/lib/fill-stats";
import { readLinkStats, type LinkStats } from "@/lib/link-stats";
import {
  readPracticeCache,
  readPracticeCacheSync,
  writePracticeCache,
} from "@/lib/practice-cache";
import type { PracticeCard } from "@/lib/practice-types";
import { t, type MessageKey } from "@/lib/i18n";

const modes: Array<{
  title: string;
  href: string;
  blurbKey: MessageKey;
  icon: typeof Shuffle;
}> = [
  { title: "MATCH", href: "/games/match", blurbKey: "practiceMatch", icon: Shuffle },
  { title: "FILL", href: "/games/fill", blurbKey: "practiceFill", icon: Type },
  // Route stays /games/link; brand label is ORDER (word-order scramble).
  { title: "ORDER", href: "/games/link", blurbKey: "practiceLink", icon: ListOrdered },
];

function warmPracticeCards() {
  if (readPracticeCacheSync()?.length || readPracticeCache()?.length) return;
  void fetch("/api/practice/cards", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return;
      const data = (await response.json()) as { cards?: PracticeCard[] };
      if (data.cards?.length) writePracticeCache(data.cards);
    })
    .catch(() => undefined);
}

export function GamesTab() {
  const { language } = useLanguage();
  const router = useRouter();
  const [fillStats, setFillStats] = useState<FillStats | null>(null);
  const [linkStats, setLinkStats] = useState<LinkStats | null>(null);

  useEffect(() => {
    router.prefetch("/games/match");
    router.prefetch("/games/fill");
    router.prefetch("/games/link");
    warmPracticeCards();
    setFillStats(readFillStats());
    setLinkStats(readLinkStats());
  }, [router]);

  return (
    <div className="space-y-3">
      <header className="-mx-3 bg-white px-5 pb-4 pt-3 text-center shadow-sm">
        <h1 className="text-[22px] font-bold tracking-wide text-[#333]">{t(language, "games")}</h1>
      </header>

      <div className="space-y-2.5">
        {modes.map(({ title, href, blurbKey, icon: Icon }) => (
          <Link
            href={href}
            key={href}
            prefetch
            className="flex items-center gap-4 rounded-[16px] bg-white px-4 py-3.5 shadow-soft transition active:scale-[.99]"
          >
            <div className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[#E8F5E9]">
              <Icon size={32} strokeWidth={1.7} className="text-[#43A047]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold uppercase tracking-wide text-[#333]">{title}</h2>
              <p className="mt-0.5 text-[13px] leading-5 text-[#757575]">{t(language, blurbKey)}</p>
            </div>
          </Link>
        ))}
      </div>

      {fillStats && fillStats.roundsPlayed > 0 ? (
        <div className="rounded-[16px] bg-white px-4 py-3.5 shadow-soft">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            FILL · {t(language, "fillPersonalBoard")}
          </p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#94A3B8]">{t(language, "fillBest")}</p>
              <p className="text-[22px] font-bold text-[#0F172A]">{fillStats.bestScore}</p>
            </div>
            <div className="text-right">
              <p className="text-[20px] leading-none text-[#F59E0B]" aria-hidden>
                {"★".repeat(fillStats.bestStars)}
                {"☆".repeat(Math.max(0, 3 - fillStats.bestStars))}
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                {fillStats.roundsPlayed} {t(language, "fillRounds").toLowerCase()}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {linkStats && linkStats.roundsPlayed > 0 ? (
        <div className="rounded-[16px] bg-white px-4 py-3.5 shadow-soft">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            ORDER · {t(language, "linkPersonalBoard")}
          </p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#94A3B8]">{t(language, "fillBest")}</p>
              <p className="text-[22px] font-bold text-[#0F172A]">{linkStats.bestScore}</p>
            </div>
            <div className="text-right">
              <p className="text-[20px] leading-none text-[#F59E0B]" aria-hidden>
                {"★".repeat(linkStats.bestStars)}
                {"☆".repeat(Math.max(0, 3 - linkStats.bestStars))}
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                {linkStats.roundsPlayed} {t(language, "fillRounds").toLowerCase()}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
