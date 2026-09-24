"use client";

import { FormEvent, useState } from "react";
import { Coffee, Languages, Send } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import type { PracticeCard } from "@/components/test-session";

const SCENARIOS = [
  { id: "hotel", title: "Hotel check-in", prompt: "You are a hotel receptionist. Start the check-in conversation." },
  { id: "restaurant", title: "Restaurant", prompt: "You are a waiter at a restaurant. Take the customer's order." },
  { id: "doctor", title: "Doctor visit", prompt: "You are a doctor. Ask about the patient's symptoms." },
  { id: "interview", title: "Job interview", prompt: "You are an interviewer. Ask the candidate an opening question." },
  { id: "taxi", title: "Taxi ride", prompt: "You are a taxi driver. Ask where the passenger wants to go." },
];

type Bubble = { id: string; role: "assistant" | "user"; text: string; showTranslation?: boolean };

export function RoleplaySession({ cards }: { cards: PracticeCard[] }) {
  const { nativeLanguage, targetLanguage } = useLanguage();
  const [scenario, setScenario] = useState<typeof SCENARIOS[number] | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);

  async function start(item: typeof SCENARIOS[number]) {
    setScenario(item);
    setLoading(true);
    try {
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "roleplay",
          scenario: item.id,
          message: item.prompt,
          cards,
          nativeLanguage,
          targetLanguage,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setBubbles([{ id: `a-${Date.now()}`, role: "assistant", text: data.answer }]);
    } catch (error) {
      setBubbles([{ id: `e-${Date.now()}`, role: "assistant", text: error instanceof Error ? error.message : "Could not start roleplay." }]);
    } finally {
      setLoading(false);
    }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!scenario || !input.trim() || loading) return;
    const message = input.trim();
    setInput("");
    setBubbles((items) => [...items, { id: `u-${Date.now()}`, role: "user", text: message }]);
    setLoading(true);
    try {
      const history = bubbles.map((item) => ({ role: item.role, content: item.text }));
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "roleplay",
          scenario: scenario.id,
          message,
          cards,
          history,
          nativeLanguage,
          targetLanguage,
        }),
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

  if (!scenario) {
    return (
      <PracticeChatShell
        title="ROLEPLAY"
        badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]"><Coffee size={15} /></span>}
      >
        <p className="px-1 text-sm text-muted">Choose your role scenario:</p>
        <div className="space-y-2">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void start(item)}
              className="flex w-full items-center rounded-[14px] border border-border bg-white px-4 py-3.5 text-left text-[15px] font-medium text-[#333] shadow-soft transition active:scale-[.99]"
            >
              {item.title}
            </button>
          ))}
        </div>
      </PracticeChatShell>
    );
  }

  return (
    <PracticeChatShell
      title="ROLEPLAY"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]"><Coffee size={15} /></span>}
      footer={(
        <form onSubmit={send} className="flex gap-2 border-t border-border bg-white p-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Your reply…"
            className="h-11 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none"
          />
          <button type="submit" disabled={loading} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white disabled:opacity-50">
            <Send size={18} />
          </button>
        </form>
      )}
    >
      <p className="text-center text-xs font-semibold uppercase tracking-wide text-muted">{scenario.title}</p>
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
                  <button
                    type="button"
                    aria-label="Translate"
                    onClick={() => setBubbles((items) => items.map((item) => item.id === bubble.id ? { ...item, showTranslation: !item.showTranslation } : item))}
                    className="transition active:scale-85"
                  >
                    <Languages size={18} />
                  </button>
                </div>
              </div>
              {bubble.showTranslation && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[12px] text-[#555]">
                  (Translation available via tutor reply in your native language on request.)
                </div>
              )}
            </div>
          </div>
        )
      ))}
      {loading && <p className="pl-12 text-sm text-muted">Thinking…</p>}
    </PracticeChatShell>
  );
}
