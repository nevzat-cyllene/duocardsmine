"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, LoaderCircle, Plus, Send } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/components/test-session";

type Scenario = {
  id: string;
  title: string;
  prompt: string;
  icon: "plus" | "hotel" | "taxi" | "restaurant" | "doctor" | "travel" | "shopping" | "interview" | "emergency";
};

const SCENARIOS: Scenario[] = [
  { id: "hotel", title: "Hotel", prompt: "You are a hotel receptionist. Start check-in.", icon: "hotel" },
  { id: "taxi", title: "Ordering a taxi", prompt: "You are a taxi driver. Ask where to go.", icon: "taxi" },
  { id: "restaurant", title: "Restaurant", prompt: "You are a waiter. Take the customer's order.", icon: "restaurant" },
  { id: "doctor", title: "Doctor's Visit", prompt: "You are a doctor. Ask about symptoms.", icon: "doctor" },
  { id: "travel", title: "Travel agency", prompt: "You are a travel agent. Help plan a trip.", icon: "travel" },
  { id: "shopping", title: "Shopping", prompt: "You are a shop assistant helping a customer.", icon: "shopping" },
  { id: "interview", title: "Job interview", prompt: "You are a job interviewer. Ask an opening question.", icon: "interview" },
  { id: "emergency", title: "Emergency situation", prompt: "You are an emergency operator. Ask what happened.", icon: "emergency" },
];

type Bubble = {
  id: string;
  role: "assistant" | "user";
  text: string;
  showTranslation?: boolean;
  translation?: string | null;
  translating?: boolean;
};

async function translateBubble(text: string) {
  try {
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 400), from: "en", to: "tr" }),
    });
    const data = (await response.json()) as { translation?: string; code?: string };
    const translation = String(data.translation || "").trim();
    if (!translation || data.code === "QUOTA" || /MYMEMORY WARNING/i.test(translation)) return null;
    return translation;
  } catch {
    return null;
  }
}

function ScenarioIcon({ type }: { type: Scenario["icon"] }) {
  if (type === "plus") {
    return (
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#00AEEF] text-white shadow-md">
        <Plus size={28} strokeWidth={2.5} />
      </div>
    );
  }
  const colors: Record<string, string> = {
    hotel: "#42A5F5",
    taxi: "#FFCA28",
    restaurant: "#FF7043",
    doctor: "#66BB6A",
    travel: "#AB47BC",
    shopping: "#EC407A",
    interview: "#5C6BC0",
    emergency: "#EF5350",
  };
  const labels: Record<string, string> = {
    hotel: "🏨",
    taxi: "🚕",
    restaurant: "👨‍🍳",
    doctor: "👩‍⚕️",
    travel: "🧳",
    shopping: "🛍️",
    interview: "💼",
    emergency: "☎️",
  };
  return (
    <div
      className="flex h-16 w-16 items-center justify-center rounded-2xl text-3xl"
      style={{ background: `${colors[type]}22` }}
    >
      {labels[type]}
    </div>
  );
}

export function RoleplaySession({ cards }: { cards: PracticeCard[] }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);

  const scenarioTitles: Record<string, { tr: string; en: string }> = {
    hotel: { tr: "Otel", en: "Hotel" },
    taxi: { tr: "Taksi çağırma", en: "Ordering a taxi" },
    restaurant: { tr: "Restoran", en: "Restaurant" },
    doctor: { tr: "Doktor ziyareti", en: "Doctor's Visit" },
    travel: { tr: "Seyahat acentesi", en: "Travel agency" },
    shopping: { tr: "Alışveriş", en: "Shopping" },
    interview: { tr: "İş görüşmesi", en: "Job interview" },
    emergency: { tr: "Acil durum", en: "Emergency situation" },
  };

  async function start(item: Scenario) {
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
      <div className="mx-auto max-w-md space-y-3 pb-6">
        <header className="-mx-3 mb-1 flex items-center justify-between bg-white px-3 py-3 shadow-sm">
          <Link href="/practice" aria-label="Geri" className="text-[#555]"><ArrowLeft size={22} /></Link>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">ROLEPLAY</h1>
          <span className="w-5" />
        </header>

        <button
          type="button"
          onClick={() => void start({ id: "custom", title: t(language, "createRoleplay"), prompt: "Start a free-form roleplay conversation with the learner in English. Ask what situation they want to practice.", icon: "plus" })}
          className="flex w-full flex-col items-center gap-3 rounded-[16px] bg-white px-4 py-8 shadow-soft transition active:scale-[.99]"
        >
          <ScenarioIcon type="plus" />
          <span className="text-[16px] font-bold text-[#333]">{t(language, "createRoleplay")}</span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void start(item)}
              className="flex flex-col items-center gap-2.5 rounded-[14px] bg-white px-3 py-5 shadow-soft transition active:scale-[.99]"
            >
              <ScenarioIcon type={item.icon} />
              <span className="text-center text-[13px] font-semibold leading-4 text-[#444]">
                {scenarioTitles[item.id]?.[language] || item.title}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <PracticeChatShell
      title="ROLEPLAY"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">🎭</span>}
      footer={(
        <form onSubmit={send} className="flex gap-2 border-t border-border bg-white p-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t(language, "yourReply")}
            className="h-11 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none"
          />
          <button type="submit" disabled={loading} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white disabled:opacity-50">
            <Send size={18} />
          </button>
        </form>
      )}
    >
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {scenarioTitles[scenario.id]?.[language] || scenario.title}
        </p>
        <button type="button" onClick={() => { setScenario(null); setBubbles([]); }} className="text-xs font-semibold text-accent">{t(language, "change")}</button>
      </div>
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
                    aria-busy={bubble.translating || undefined}
                    disabled={bubble.translating}
                    onClick={() => {
                      void (async () => {
                        const opening = !bubble.showTranslation;
                        setBubbles((items) =>
                          items.map((item) =>
                            item.id === bubble.id
                              ? {
                                  ...item,
                                  showTranslation: !item.showTranslation,
                                  translating: opening && !item.translation,
                                }
                              : item,
                          ),
                        );
                        if (!opening || bubble.translation || bubble.translating) return;
                        const translation = await translateBubble(bubble.text);
                        setBubbles((items) =>
                          items.map((item) =>
                            item.id === bubble.id
                              ? { ...item, translation, translating: false }
                              : item,
                          ),
                        );
                      })();
                    }}
                    className="flex h-[18px] w-[18px] items-center justify-center transition active:scale-85 disabled:opacity-70"
                  >
                    {bubble.translating ? (
                      <LoaderCircle size={18} strokeWidth={2} className="animate-spin text-[#64B5F6]" />
                    ) : (
                      <Languages size={18} />
                    )}
                  </button>
                </div>
              </div>
              {bubble.showTranslation && !bubble.translating && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
                  {bubble.translation || (language === "tr" ? "Çeviri bulunamadı." : "No translation.")}
                </div>
              )}
            </div>
          </div>
        )
      ))}
    </PracticeChatShell>
  );
}
