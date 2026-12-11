"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ListOrdered, Shuffle, Type } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { readFillStats, type FillStats } from "@/lib/fill-stats";
import {
  gamesActivityTotal,
  readGamesLifetimeCounts,
  readGamesWeekCounts,
  type GamesActivityCounts,
} from "@/lib/games-activity";
import { prewarmLinkCluesFromCards } from "@/lib/link-clue-cache";
import { readLinkStats, type LinkStats } from "@/lib/link-stats";
import { refreshPracticeCards } from "@/lib/practice-cards-client";
import {
  hasFreshPracticeCache,
  readPracticeCache,
  readPracticeCacheSync,
  restorePracticeCache,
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

function warmPracticeCards(
  fromLang: string,
  onCards?: (cards: PracticeCard[]) => void,
) {
  const cached = readPracticeCacheSync() || readPracticeCache();
  if (cached?.length && hasFreshPracticeCache(60_000, fromLang)) {
    onCards?.(cached);
    return;
  }
  const initial = cached?.length ? Promise.resolve(cached) : restorePracticeCache(fromLang);
  void initial
    .then((cards) => {
      if (cards?.length) onCards?.(cards);
      if (cards?.length && hasFreshPracticeCache(60_000, fromLang)) return null;
      return refreshPracticeCards(fromLang);
    })
    .then((cards) => {
      if (cards?.length) onCards?.(cards);
    })
    .catch(() => undefined);
}

function starsLine(stars: number) {
  const n = Math.max(0, Math.min(3, stars));
  return `${"★".repeat(n)}${"☆".repeat(3 - n)}`;
}

export function GamesTab() {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const router = useRouter();
  const [fillStats, setFillStats] = useState<FillStats | null>(null);
  const [linkStats, setLinkStats] = useState<LinkStats | null>(null);
  const [week, setWeek] = useState<GamesActivityCounts | null>(null);
  const [lifetime, setLifetime] = useState<GamesActivityCounts | null>(null);

  useEffect(() => {
    const study = targetLanguage || "en";
    const native = nativeLanguage || "tr";
    router.prefetch("/games/match");
    router.prefetch("/games/fill");
    router.prefetch("/games/link");
    warmPracticeCards(study, (cards) => {
      void prewarmLinkCluesFromCards(cards, study, native);
    });
    setFillStats(readFillStats());
    setLinkStats(readLinkStats());
    setWeek(readGamesWeekCounts());
    setLifetime(readGamesLifetimeCounts());
  }, [router, nativeLanguage, targetLanguage]);

  const weekCounts = week ?? { match: 0, fill: 0, link: 0 };
  const showBoard =
    gamesActivityTotal(weekCounts) > 0 ||
    (lifetime != null && gamesActivityTotal(lifetime) > 0) ||
    (fillStats != null && fillStats.roundsPlayed > 0) ||
    (linkStats != null && linkStats.roundsPlayed > 0);

  const rows: Array<{ label: string; count: number }> = [
    { label: "MATCH", count: weekCounts.match },
    { label: "FILL", count: weekCounts.fill },
    { label: "ORDER", count: weekCounts.link },
  ];

  const bestBits: string[] = [];
  if (fillStats && fillStats.bestScore > 0) {
    bestBits.push(`FILL ${fillStats.bestScore} ${starsLine(fillStats.bestStars)}`);
  }
  if (linkStats && linkStats.bestScore > 0) {
    bestBits.push(`ORDER ${linkStats.bestScore} ${starsLine(linkStats.bestStars)}`);
  }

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

      {showBoard ? (
        <div className="rounded-[16px] bg-white px-4 py-3.5 shadow-soft">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            {t(language, "gamesWeekActivity")}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {rows.map(({ label, count }) => (
              <div key={label} className="min-w-0 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{label}</p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums text-[#0F172A]">{count}</p>
                <p className="text-[11px] text-[#94A3B8]">{t(language, "fillRounds").toLowerCase()}</p>
              </div>
            ))}
          </div>
          {bestBits.length > 0 ? (
            <p className="mt-3 border-t border-[#F1F5F9] pt-2.5 text-[12px] leading-5 text-[#64748B]">
              <span className="font-semibold text-[#94A3B8]">{t(language, "gamesBestLine")}</span>
              {" · "}
              {bestBits.join(" · ")}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
