"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, ChevronDown, Palette } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { MyCardsPanel } from "@/components/my-cards-panel";
import { HomeHero } from "@/components/home-hero";
import { AppWordmark } from "@/components/app-logo";
import { useTheme } from "next-themes";
import { t } from "@/lib/i18n";
import type { StreakStats } from "@/lib/streak";
import { metricBucket } from "@/lib/progress-display";
import { writePracticeCache } from "@/lib/practice-cache";
import type { PracticeCard } from "@/lib/practice-types";

export type DashboardCard = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
  state: string;
  review_box?: number | null;
  due_at?: string | null;
};

const LANG_LABELS: Record<string, { tr: string; en: string }> = {
  en: { tr: "İngilizce", en: "English" },
  tr: { tr: "Türkçe", en: "Turkish" },
  de: { tr: "Almanca", en: "German" },
  es: { tr: "İspanyolca", en: "Spanish" },
  fr: { tr: "Fransızca", en: "French" },
};

export function DashboardView({ cards: initialCards, streakStats }: { cards: DashboardCard[]; streakStats: StreakStats }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [cards, setCards] = useState(initialCards);
  const [langOpen, setLangOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setCards(initialCards); }, [initialCards]);

  const refreshProgress = useCallback(async () => {
    try {
      const response = await fetch("/api/practice/cards", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { cards: PracticeCard[] };
      const next = (data.cards || []).map((card) => ({
        id: card.id,
        target: card.target,
        translation: card.translation,
        example: card.example,
        image_url: null as string | null,
        created_at: card.created_at || "",
        state: card.state || "NEW",
        review_box: card.review_box ?? 0,
        due_at: card.due_at ?? null,
      }));
      // Preserve image_url from current list when API doesn't send it.
      setCards((prev) => {
        const images = new Map(prev.map((c) => [c.id, c.image_url]));
        return next.map((c) => ({ ...c, image_url: images.get(c.id) ?? null }));
      });
      writePracticeCache(data.cards || []);
      setNow(Date.now());
    } catch {
      /* keep current */
    }
  }, []);

  useEffect(() => {
    void refreshProgress();
    const onVis = () => {
      if (document.visibilityState === "visible") void refreshProgress();
    };
    const onFocus = () => { void refreshProgress(); };
    window.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    // Tick so due_at crossings move cards between ÖĞREN / PRATİK without reload.
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(tick);
    };
  }, [refreshProgress]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setLangOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toLearn = cards.filter((card) => metricBucket(card, now) === "toLearn").length;
  const practiced = cards.filter((card) => metricBucket(card, now) === "practiced").length;
  const learned = cards.filter((card) => metricBucket(card, now) === "learned").length;
  const targetLabel = LANG_LABELS[targetLanguage]?.[language] || targetLanguage.toUpperCase();
  const nativeLabel = LANG_LABELS[nativeLanguage]?.[language] || nativeLanguage.toUpperCase();
  const heroMessage = streakStats.todayGoalMet
    ? (language === "tr" ? "Bugünkü ateş hedefini tamamladın!" : "You hit today's fire goal!")
    : t(language, "heroTr");

  return (
    <div className="space-y-4">
      <div className="px-1 pt-0.5">
        <AppWordmark />
      </div>
      <header className="flex items-center justify-between px-1 py-1">
        <button
          type="button"
          aria-label="Theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="rounded-full p-2 text-muted transition active:scale-90"
        >
          <Palette size={22} strokeWidth={1.6} />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setLangOpen((value) => !value)}
            className="flex items-center gap-1.5 text-[17px] font-medium text-foreground"
            aria-expanded={langOpen}
          >
            <span className="text-lg leading-none">{targetLanguage === "en" ? "🇺🇸" : "🏳️"}</span>
            <span className="text-lg leading-none">{nativeLanguage === "tr" ? "🇹🇷" : "🏳️"}</span>
            <span className="ml-0.5">{targetLabel}</span>
            <ChevronDown size={16} className={`text-muted transition ${langOpen ? "rotate-180" : ""}`} />
          </button>
          {langOpen && (
            <div className="absolute left-1/2 top-full z-30 mt-2 w-56 -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-white py-1 shadow-lg">
              <div className="border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(language, "languages")}
              </div>
              <p className="px-3 py-2 text-[13px] text-[#555]">
                {t(language, "native")}: <strong>{nativeLabel}</strong>
                <br />
                {t(language, "target")}: <strong>{targetLabel}</strong>
              </p>
              <Link
                href="/settings/languages"
                onClick={() => setLangOpen(false)}
                className="block px-3 py-2.5 text-[14px] font-medium text-accent hover:bg-background"
              >
                {t(language, "languageSettings")}
              </Link>
            </div>
          )}
        </div>

        <Link href="/profile" aria-label="Stats" className="rounded-full p-2 text-muted transition active:scale-90">
          <BarChart3 size={22} strokeWidth={1.6} />
        </Link>
      </header>

      <section className="overflow-hidden rounded-[20px] bg-white shadow-soft">
        <div className="p-3 pb-0">
          <HomeHero
            learned={streakStats.todayFires}
            total={streakStats.dailyGoal}
            streak={streakStats.streakDays}
            message={heroMessage}
          />
        </div>
        <div className="grid grid-cols-3 divide-x divide-border px-2 py-5 text-center">
          <Metric label={t(language, "toLearn")} value={String(toLearn)} color="text-to-learn" />
          <Metric label={t(language, "practiced")} value={String(practiced)} color="text-practiced" />
          <Metric label={t(language, "learned")} value={String(learned)} color="text-learned" />
        </div>
      </section>

      <div className="flex w-full justify-center px-2">
        <Link href="/learn" prefetch className="duo-btn w-[92%] max-w-md">
          {t(language, "startLearning")}
        </Link>
      </div>

      <MyCardsPanel initialCards={cards} onCardsChange={setCards} />
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-[24px] font-bold leading-none ${color}`}>{value}</p>
    </div>
  );
}
