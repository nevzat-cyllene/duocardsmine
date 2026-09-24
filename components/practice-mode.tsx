"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mic, Send } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { TestSession } from "@/components/test-session";
import { speakText } from "@/lib/speech";

type Card = { id: string; target: string; translation: string | null; example: string | null };

export function PracticeMode({ mode, cards }: { mode: string; cards: Card[] }) {
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState("");
  const [current, setCurrent] = useState(0);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const card = cards[current % Math.max(1, cards.length)];
  const title = mode.replaceAll("-", " ").toUpperCase();

  if (mode === "test") return <TestSession cards={cards} />;

  function checkAnswer() {
    if (!card) return;
    const correct = answer.trim().toLocaleLowerCase() === (card.translation || "").trim().toLocaleLowerCase();
    setResult(correct ? "correct" : `Cevap: ${card.translation || "—"}`);
  }

  async function askAi() {
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/ai/practice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, message, cards }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage(data.answer);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "AI yanıt vermedi.");
    } finally {
      setLoading(false);
    }
  }

  if (!cards.length && mode !== "ask" && mode !== "roleplay" && mode !== "comprehension") return <EmptyPractice title={title} />;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <header className="flex items-center gap-3">
        <Link href="/practice" aria-label="Geri" className="text-muted"><ArrowLeft size={22} /></Link>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">PRACTICE</p>
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
      </header>

      {mode === "listen" ? (
        <div className="space-y-3">
          {cards.map((item) => (
            <div key={item.id} className="app-card flex items-center gap-3 p-5">
              <SpeakButton text={item.target} size={22} className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-sky-500 dark:bg-sky-950" />
              <div>
                <p className="font-bold">{item.target}</p>
                <p className="text-sm text-muted">{item.translation}</p>
              </div>
            </div>
          ))}
        </div>
      ) : mode === "match" ? (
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
      ) : mode === "test" ? (
        <div className="app-card space-y-5 p-6">
          <p className="text-sm text-muted">Türkçe karşılığını yaz.</p>
          <h2 className="text-3xl font-bold">{card?.target}</h2>
          <input value={answer} onChange={(event) => setAnswer(event.target.value)} onKeyDown={(event) => event.key === "Enter" && checkAnswer()} placeholder="Cevabın" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" />
          <button type="button" onClick={checkAnswer} className="tap-target w-full bg-accent font-semibold text-white">Cevabı kontrol et</button>
          {result && <p className={`rounded-xl p-4 text-sm ${result === "correct" ? "bg-green-50 text-green-700" : "bg-orange-50 text-orange-700"}`}>{result === "correct" ? "Doğru!" : result}</p>}
          <button type="button" onClick={() => { setCurrent((value) => value + 1); setAnswer(""); setResult(""); }} className="text-sm font-semibold text-accent">Sonraki karta geç →</button>
        </div>
      ) : mode === "speak" ? (
        <div className="app-card space-y-5 p-6 text-center">
          <Mic className="mx-auto text-accent" size={50} />
          <h2 className="text-3xl font-bold">{card?.target}</h2>
          <button type="button" onClick={() => speakText(card?.target || "")} className="tap-target mx-auto bg-accent font-semibold text-white">
            Dinle ve tekrar et
          </button>
          <p className="text-sm text-muted">Mikrofon değerlendirmesi bir sonraki ses motoru güncellemesinde aktifleşecek.</p>
        </div>
      ) : (
        <div className="app-card space-y-4 p-6">
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder={mode === "roleplay" ? "Senaryoyu başlat…" : "AI eğitmene sor…"} className="min-h-32 w-full resize-none rounded-2xl border border-border bg-background p-4 outline-none ring-accent focus:ring-2" />
          <button type="button" disabled={loading} onClick={askAi} className="tap-target w-full bg-accent font-semibold text-white">
            <Send size={17} className="mr-2" />{loading ? "Yanıt hazırlanıyor…" : "Gönder"}
          </button>
          {message && <div className="rounded-2xl bg-background p-4 text-sm leading-6">{message}</div>}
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
