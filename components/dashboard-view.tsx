"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BarChart3, ChevronDown, Download, Palette } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { MyCardsPanel } from "@/components/my-cards-panel";
import { HomeHero } from "@/components/home-hero";
import { AppWordmark } from "@/components/app-logo";
import { StatsPanel } from "@/components/stats-panel";
import { useTheme } from "next-themes";
import { t } from "@/lib/i18n";
import type { ActivityStats } from "@/lib/activity-stats";
import type { StreakStats } from "@/lib/streak";
import { metricBucket } from "@/lib/progress-display";
import {
  applyProgressPatches,
  subscribeProgressPatches,
} from "@/lib/progress-live";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __cylleneBip?: BeforeInstallPromptEvent | null;
  }
}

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

export function DashboardView({
  cards: initialCards,
  streakStats,
  activityStats: initialActivity,
}: {
  cards: DashboardCard[];
  streakStats: StreakStats;
  activityStats: ActivityStats;
}) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [cards, setCards] = useState(initialCards);
  const [langOpen, setLangOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [showInstall, setShowInstall] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const wasHiddenRef = useRef(false);

  // Server snapshot + any live review patches (updates counts as soon as a card is swiped).
  useEffect(() => {
    setCards(applyProgressPatches(initialCards));
  }, [initialCards]);

  useEffect(() => {
    return subscribeProgressPatches((patch) => {
      setCards((prev) =>
        prev.map((card) =>
          card.id === patch.cardId
            ? {
                ...card,
                state: patch.state,
                review_box: patch.review_box,
                due_at: patch.due_at,
              }
            : card,
        ),
      );
    });
  }, []);

  // Soft refresh when returning to the tab (keeps lists in sync with DB).
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        wasHiddenRef.current = true;
        return;
      }
      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        router.refresh();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  // Only tick due labels / bucket crossings; never replace the card set here.
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setLangOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setShowInstall(!standalone);
  }, []);

  const toLearn = cards.filter((card) => metricBucket(card, now) === "toLearn").length;
  const practiced = cards.filter((card) => metricBucket(card, now) === "practiced").length;
  const learned = cards.filter((card) => metricBucket(card, now) === "learned").length;
  const targetLabel = LANG_LABELS[targetLanguage]?.[language] || targetLanguage.toUpperCase();
  const nativeLabel = LANG_LABELS[nativeLanguage]?.[language] || nativeLanguage.toUpperCase();
  const heroMessage = streakStats.todayGoalMet
    ? language === "tr"
      ? "Bugünkü ateş hedefini tamamladın!"
      : "You hit today's fire goal!"
    : t(language, "heroTr");

  return (
    <div className="space-y-4">
      <div className="px-1 pt-0.5">
        <AppWordmark />
      </div>
      {showInstall ? (
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-2xl bg-[#1565C0] px-4 py-3 text-left text-white shadow-[0_6px_18px_rgba(21,101,192,0.28)] transition active:scale-[0.99]"
          onClick={() => {
            const bip = window.__cylleneBip;
            if (bip) {
              void (async () => {
                await bip.prompt();
                const choice = await bip.userChoice;
                if (choice.outcome === "accepted") {
                  setShowInstall(false);
                  window.__cylleneBip = null;
                }
              })();
              return;
            }
            const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
            window.alert(
              ios
                ? "Safari: Paylaş → Ana Ekrana Ekle"
                : "Chrome menüsü (⋮) → Uygulamayı yükle / Install app",
            );
          }}
        >
          <Download size={20} strokeWidth={2.2} />
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-5">Uygulamayı yükle</span>
            <span className="mt-0.5 block text-[12px] leading-4 text-white/85">
              Ana ekrana ekle — veya Chrome ⋮ menüsünden Yükle
            </span>
          </span>
        </button>
      ) : null}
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

        <button
          type="button"
          aria-label={language === "tr" ? "İstatistikler" : "Statistics"}
          aria-pressed={statsOpen}
          onClick={() => setStatsOpen(true)}
          className={`rounded-full p-2 transition active:scale-90 ${
            statsOpen ? "text-[#43A047]" : "text-muted"
          }`}
        >
          <BarChart3 size={22} strokeWidth={1.6} />
        </button>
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

      <StatsPanel
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        stats={{
          ...initialActivity,
          streakDays: streakStats.streakDays,
        }}
        language={language}
      />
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
