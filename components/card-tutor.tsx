"use client";

import { FormEvent, useState } from "react";
import { MessageCircle, Send } from "lucide-react";

type Message = { role: "user" | "assistant"; text: string };

export function CardTutor({ cardId }: { cardId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage(value = input) {
    const message = value.trim();
    if (!message || loading) return;
    setInput("");
    setError("");
    setMessages((current) => [...current, { role: "user", text: message }]);
    setLoading(true);
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId, message }) });
      const data = await response.json() as { reply?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "AI yanıt veremedi.");
      setMessages((current) => [...current, { role: "assistant", text: data.reply || "" }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "AI yanıt veremedi.");
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  return <section className="app-card p-5">
    <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 text-accent"><MessageCircle size={21} /></span><div><h2 className="font-semibold">Kelime koçu</h2><p className="text-xs text-muted">Bu kartı AI ile çalış</p></div></div>
    {messages.length > 0 && <div className="mt-4 space-y-2">{messages.map((message, index) => <div key={`${message.role}-${index}`} className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === "user" ? "ml-auto bg-accent text-white" : "bg-background text-foreground"}`}>{message.text}</div>)}</div>}
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void sendMessage("Bu kelimeyi basitçe açıkla ve iki İngilizce örnek ver.")} className="rounded-full border border-border px-3 py-2 text-xs text-muted transition hover:border-accent hover:text-accent">Basitçe açıkla</button><button type="button" onClick={() => void sendMessage("Bu kelimeyle günlük hayattan üç doğal örnek ver.")} className="rounded-full border border-border px-3 py-2 text-xs text-muted transition hover:border-accent hover:text-accent">Örnek ver</button><button type="button" onClick={() => void sendMessage("Beni bu kelimeyle kısa bir quiz yaparak test et.")} className="rounded-full border border-border px-3 py-2 text-xs text-muted transition hover:border-accent hover:text-accent">Quiz yap</button></div>
    <form onSubmit={submit} className="mt-3 flex items-center gap-2 rounded-2xl border border-border bg-background p-2"><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Bu kelime hakkında sor..." className="min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" /><button type="submit" disabled={loading || !input.trim()} aria-label="Gönder" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white disabled:opacity-40"><Send size={17} /></button></form>
    {loading && <p className="mt-2 text-xs text-muted">Koç düşünüyor...</p>}
    {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
  </section>;
}
