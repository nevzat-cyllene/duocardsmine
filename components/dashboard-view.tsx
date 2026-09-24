"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarChart3, ChevronDown, Palette } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { MyCardsPanel } from "@/components/my-cards-panel";
import { HomeHero } from "@/components/home-hero";
import { useTheme } from "next-themes";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

export function DashboardView({ cards: initialCards }: { cards: Card[] }) {
  const { language, toggleLanguage } = useLanguage();
  const tr = language === "tr";
  const { theme, setTheme } = useTheme();
  const [cards, setCards] = useState(initialCards);
  useEffect(() => { setCards(initialCards); }, [initialCards]);

  const toLearn = cards.filter((card) => card.state === "NEW").length;
  const practiced = cards.filter((card) => card.state === "LEARNING").length;
  const learned = cards.filter((card) => card.state === "LEARNED" || card.state === "KNOWN").length;
  const dailyDone = Math.min(learned + practiced, 10);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between px-1 py-1">
        <button
          type="button"
          aria-label="Theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="rounded-full p-2 text-muted transition active:scale-90"
        >
          <Palette size={22} strokeWidth={1.6} />
        </button>

        <button type="button" onClick={toggleLanguage} className="flex items-center gap-1.5 text-[17px] font-medium text-foreground">
          <span className="text-lg leading-none">🇬🇧</span>
          <span className="text-lg leading-none">🇹🇷</span>
          <span className="ml-0.5">English</span>
          <ChevronDown size={16} className="text-muted" />
        </button>

        <Link href="/profile" aria-label="Stats" className="rounded-full p-2 text-muted transition active:scale-90">
          <BarChart3 size={22} strokeWidth={1.6} />
        </Link>
      </header>

      <section className="overflow-hidden rounded-[20px] bg-white shadow-soft">
        <div className="p-3 pb-0">
          <HomeHero
            learned={dailyDone}
            total={10}
            streak={3}
            message={tr ? "Harika bir şey inşa ediyorsun, kart kart!" : "You're building something amazing, one card at a time!"}
          />
        </div>
        <div className="grid grid-cols-3 divide-x divide-border px-2 py-5 text-center">
          <Metric label="TO LEARN" value={String(toLearn)} color="text-to-learn" />
          <Metric label="PRACTICED" value={String(practiced)} color="text-practiced" />
          <Metric label="LEARNED" value={String(learned)} color="text-learned" />
        </div>
      </section>

      <Link href="/learn" className="duo-btn mx-auto block w-[94%] max-w-md no-underline">
        START LEARNING
      </Link>

      <MyCardsPanel initialCards={cards} onCardsChange={setCards} />
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-[32px] font-bold leading-none ${color}`}>{value}</p>
    </div>
  );
}
