"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Flame, Sparkles } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import { useLanguage } from "@/components/language-provider";
import { MyCardsPanel } from "@/components/my-cards-panel";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

export function DashboardView({ cards: initialCards }: { cards: Card[] }) {
  const { language } = useLanguage();
  const tr = language === "tr";
  const [cards, setCards] = useState(initialCards);
  useEffect(() => { setCards(initialCards); }, [initialCards]);
  const toLearn = cards.filter((card) => card.state === "NEW").length;
  const practiced = cards.filter((card) => card.state === "LEARNING").length;
  const learned = cards.filter((card) => card.state === "LEARNED" || card.state === "KNOWN").length;

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between rounded-b-3xl bg-surface px-2 pb-5 pt-1">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent"><Sparkles size={23} /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">WordNest</p>
            <h1 className="text-xl font-bold">English <ChevronDown className="ml-1 inline" size={18} /></h1>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-700 dark:bg-orange-950 dark:text-orange-300">
          <Flame size={17} /> 0
        </div>
      </header>

      <section className="overflow-hidden rounded-[2rem] bg-surface p-5 shadow-soft">
        <div className="relative flex min-h-44 items-center justify-center overflow-hidden rounded-3xl bg-gradient-to-b from-sky-50 to-cyan-100 dark:from-sky-950 dark:to-cyan-950">
          <div className="absolute left-6 top-6 rounded-2xl border border-sky-100 bg-white/85 px-4 py-3 text-sm font-medium shadow-sm dark:border-sky-900 dark:bg-slate-900/80">
            {tr ? <>Bir kart, bir adım<br /><span className="text-muted">Bugün de devam et!</span></> : <>One card, one step<br /><span className="text-muted">Keep going today!</span></>}
          </div>
          <div className="flex h-24 w-24 items-center justify-center rounded-[2rem] bg-accent text-5xl text-white shadow-lg">✦</div>
        </div>
        <div className="mt-5 grid grid-cols-3 divide-x divide-border text-center">
          <Metric label={tr ? "ÖĞREN" : "TO LEARN"} value={String(toLearn)} color="text-sky-600" />
          <Metric label={tr ? "PRATİK" : "PRACTICED"} value={String(practiced)} color="text-green-600" />
          <Metric label={tr ? "ÖĞRENİLDİ" : "LEARNED"} value={String(learned)} color="text-amber-600" />
        </div>
      </section>

      <Link href="/learn" className="tap-target mx-auto h-14 w-[92%] rounded-full bg-accent text-base font-bold tracking-wide text-white shadow-lg shadow-cyan-200 dark:shadow-none">
        {tr ? "ÖĞRENMEYE BAŞLA" : "START LEARNING"} <ArrowRight size={19} className="ml-2" />
      </Link>

      <MyCardsPanel initialCards={cards} onCardsChange={setCards} />

      <section>
        <SectionHeading title={tr ? "Bugünkü ilerleme" : "Today’s progress"} />
        <div className="app-card p-5">
          <div className="mb-3 flex justify-between text-sm">
            <span className="text-muted">{tr ? "Günlük hedef" : "Daily goal"}</span>
            <span className="font-semibold">0 / 10</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-accent/10">
            <div className="h-full w-0 rounded-full bg-accent" />
          </div>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <p className={`text-3xl font-bold ${color}`}>{value}</p>
      <p className="mt-1 text-[10px] font-semibold tracking-wide text-muted">{label}</p>
    </div>
  );
}
