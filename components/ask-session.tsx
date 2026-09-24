"use client";

import { FormEvent, useState } from "react";
import { Languages, MessageCircle, Send } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/components/test-session";

type Bubble = { id: string; role: "assistant" | "user"; text: string; showTranslation?: boolean; translation?: string };

export function AskSession({ cards }: { cards: PracticeCard[] }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([{
    id: "intro",
    role: "assistant",
    text: language === "tr"
      ? "Kartların hakkında her şeyi sor — anlam, örnek veya dilbilgisi."
      : "Ask me anything about your cards — meanings, examples, or grammar.",
    translation: language === "tr"
      ? "Ask me anything about your cards — meanings, examples, or grammar."
      : "Kartların hakkında her şeyi sor — anlam, örnek veya dilbilgisi.",
  }]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const message = input.trim();
    if (!message || loading) return;
    setInput("");
    setBubbles((items) => [...items, { id: `u-${Date.now()}`, role: "user", text: message }]);
    setLoading(true);
    try {
      const history = bubbles.map((item) => ({ role: item.role, content: item.text }));
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ask", message, cards, history, nativeLanguage, targetLanguage }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setBubbles((items) => [...items, { id: `a-${Date.now()}`, role: "assistant", text: data.answer }]);
    } catch (error) {
      setBubbles((items) => [...items, { id: `e-${Date.now()}`, role: "assistant", text: error instanceof Error ? error.message : "AI yanıt vermedi." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <PracticeChatShell
      title="ASK"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]"><MessageCircle size={15} /></span>}
      footer={(
        <form onSubmit={send} className="flex gap-2 border-t border-border bg-white p-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t(language, "askTutor")}
            className="h-11 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none"
          />
          <button type="submit" disabled={loading} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white disabled:opacity-50">
            <Send size={18} />
          </button>
        </form>
      )}
    >
      {bubbles.map((bubble) => (
        bubble.role === "user" ? (
          <div key={bubble.id} className="flex justify-end">
            <div className="max-w-[78%] rounded-[16px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[14px] text-[#333]">{bubble.text}</div>
          </div>
        ) : (
          <div key={bubble.id} className="flex items-start gap-2">
            <MammothAvatar />
            <div className="max-w-[78%] overflow-hidden rounded-[16px] bg-white shadow-soft">
              <div className="px-3.5 py-3">
                <p className="text-[14px] leading-6 text-[#333]">{bubble.text}</p>
                <div className="mt-2 flex gap-3 text-icon-blue">
                  <SpeakButton text={bubble.text} size={18} />
                  {bubble.translation && (
                    <button
                      type="button"
                      aria-label="Translate"
                      onClick={() => setBubbles((items) => items.map((item) => item.id === bubble.id ? { ...item, showTranslation: !item.showTranslation } : item))}
                      className="transition active:scale-85"
                    >
                      <Languages size={18} />
                    </button>
                  )}
                </div>
              </div>
              {bubble.showTranslation && bubble.translation && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">{bubble.translation}</div>
              )}
            </div>
          </div>
        )
      ))}
    </PracticeChatShell>
  );
}
