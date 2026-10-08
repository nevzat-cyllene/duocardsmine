"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Send } from "lucide-react";
import { AskSession } from "@/components/ask-session";
import { ListenSession } from "@/components/listen-session";
import { RoleplaySession } from "@/components/roleplay-session";
import { SpeakSession } from "@/components/speak-session";
import { TestSession } from "@/components/test-session";
import { useLanguage } from "@/components/language-provider";
import type { PracticeCard } from "@/lib/practice-types";

export function PracticeMode({ mode, cards }: { mode: string; cards: PracticeCard[] }) {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [current, setCurrent] = useState(0);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const { nativeLanguage, targetLanguage } = useLanguage();
  const card = cards[current % Math.max(1, cards.length)];
  const title = mode.replaceAll("-", " ").toUpperCase();

  if (mode === "test") return <TestSession cards={cards} />;
  if (mode === "ask") return <AskSession cards={cards} />;
  if (mode === "listen") return <ListenSession cards={cards} />;
  if (mode === "speak") return <SpeakSession cards={cards} />;
  if (mode === "roleplay") return <RoleplaySession cards={cards} />;

  function checkAnswer() {
    if (!card) return;
    const correct = answer.trim().toLocaleLowerCase() === (card.translation || "").trim().toLocaleLowerCase();
    setResult(correct ? "correct" : `Cevap: ${card.translation || "—"}`);
  }

  async function askAi() {
    setLoading(true);
    setResult("");
    try {
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, message, cards, nativeLanguage, targetLanguage }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setResult(data.answer);
    } catch (error) {
      setResult(error instanceof Error ? error.message : "AI yanıt vermedi.");
    } finally {
      setLoading(false);
    }
  }

  if (!cards.length && mode !== "comprehension") return <EmptyPractice title={title} />;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <header className="flex items-center gap-3">
        <Link href="/practice" aria-label="Geri" className="text-muted"><ArrowLeft size={22} /></Link>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">PRACTICE</p>
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
      </header>

      {mode === "match" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">Kelimeyi doğru anlamıyla eşleştir.</p>
          {cards.slice(0, 6).map((item) => (
            <div key={item.id} className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setSelectedWord(item.target)} className={`rounded-2xl border p-4 text-left ${selectedWord === item.target ? "border-accent bg-accent/10" : "border-border bg-surface"}`}>{item.target}</button>
              <button
                type="button"
                onClick={() => {
                  if (selectedWord && cards.find((candidate) => candidate.target === selectedWord)?.translation === item.translation) {
                    setMatched((currentMatches) => [...currentMatches, item.id]);
                    setSelectedWord(null);
                  }
                }}
                className={`rounded-2xl border p-4 text-left ${matched.includes(item.id) ? "border-green-400 bg-green-50 text-green-700" : "border-border bg-surface"}`}
              >
                {item.translation}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="app-card space-y-4 p-6">
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="AI eğitmene sor…" className="min-h-32 w-full resize-none rounded-2xl border border-border bg-background p-4 outline-none ring-accent focus:ring-2" />
          <button type="button" disabled={loading} onClick={askAi} className="tap-target w-full bg-accent font-semibold text-white">
            <Send size={17} className="mr-2" />{loading ? "Yanıt hazırlanıyor…" : "Gönder"}
          </button>
          {result && <div className="rounded-2xl bg-background p-4 text-sm leading-6">{result}</div>}
          {mode === "mistakes" && card && (
            <div className="rounded-xl border border-border p-4">
              <p className="font-bold">{card.target}</p>
              <input value={answer} onChange={(event) => setAnswer(event.target.value)} className="mt-2 h-10 w-full rounded-xl border border-border px-3" />
              <button type="button" onClick={checkAnswer} className="mt-2 text-sm font-semibold text-accent">Kontrol et</button>
              <button type="button" onClick={() => setCurrent((value) => value + 1)} className="ml-3 text-sm text-muted">Sonraki</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EmptyPractice({ title }: { title: string }) {
  return (
    <div className="space-y-5 text-center">
      <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted"><ArrowLeft size={18} /> Practice</Link>
      <div className="app-card px-6 py-12">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-3 text-sm text-muted">Bu modu kişiselleştirmek için önce birkaç kelime ekle.</p>
        <Link href="/cards/new" className="tap-target mt-6 bg-accent font-semibold text-white">Kelime ekle</Link>
      </div>
    </div>
  );
}
