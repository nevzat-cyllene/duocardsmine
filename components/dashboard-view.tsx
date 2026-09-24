"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BarChart3, ChevronDown, Palette } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { MyCardsPanel } from "@/components/my-cards-panel";
import { HomeHero } from "@/components/home-hero";
import { useTheme } from "next-themes";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

const LANG_LABELS: Record<string, string> = { en: "English", tr: "Turkish", de: "German", es: "Spanish", fr: "French" };

export function DashboardView({ cards: initialCards }: { cards: Card[] }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const tr = language === "tr";
  const { theme, setTheme } = useTheme();
  const [cards, setCards] = useState(initialCards);
  const [langOpen, setLangOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setCards(initialCards); }, [initialCards]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setLangOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toLearn = cards.filter((card) => card.state === "NEW").length;
  const practiced = cards.filter((card) => card.state === "LEARNING").length;
  const learned = cards.filter((card) => card.state === "LEARNED" || card.state === "KNOWN").length;
  const dailyDone = Math.min(learned + practiced, 10);
  const targetLabel = LANG_LABELS[targetLanguage] || targetLanguage.toUpperCase();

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

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setLangOpen((value) => !value)}
            className="flex items-center gap-1.5 text-[17px] font-medium text-foreground"
            aria-expanded={langOpen}
          >
            <span className="text-lg leading-none">{targetLanguage === "en" ? "🇬🇧" : "🏳️"}</span>
            <span className="text-lg leading-none">{nativeLanguage === "tr" ? "🇹🇷" : "🏳️"}</span>
            <span className="ml-0.5">{targetLabel}</span>
            <ChevronDown size={16} className={`text-muted transition ${langOpen ? "rotate-180" : ""}`} />
          </button>
          {langOpen && (
            <div className="absolute left-1/2 top-full z-30 mt-2 w-56 -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-white py-1 shadow-lg">
              <div className="border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                {tr ? "Diller" : "Languages"}
              </div>
              <p className="px-3 py-2 text-[13px] text-[#555]">
                {tr ? "Ana dil" : "Native"}: <strong>{LANG_LABELS[nativeLanguage] || nativeLanguage}</strong>
                <br />
                {tr ? "Hedef" : "Target"}: <strong>{targetLabel}</strong>
              </p>
              <Link
                href="/settings/languages"
                onClick={() => setLangOpen(false)}
                className="block px-3 py-2.5 text-[14px] font-medium text-accent hover:bg-background"
              >
                {tr ? "Dil ayarları…" : "Language settings…"}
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

      <div className="flex w-full justify-center px-2">
        <Link href="/learn" className="duo-btn w-[92%] max-w-md">
          START LEARNING
        </Link>
      </div>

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
