"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, LoaderCircle, Plus, Send, Sparkles, X } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { RoleplayTypewriter } from "@/components/roleplay-typewriter";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/components/test-session";

type Scenario = {
  id: string;
  title: string;
  prompt: string;
  characterBrief?: string;
  icon:
    | "plus"
    | "hotel"
    | "taxi"
    | "restaurant"
    | "doctor"
    | "travel"
    | "shopping"
    | "interview"
    | "emergency"
    | "daily"
    | "philosophy"
    | "ideology"
    | "history"
    | "psychology"
    | "power"
    | "motivation"
    | "engineering"
    | "napoleon";
};

const SCENARIOS: Scenario[] = [
  { id: "hotel", title: "Hotel", prompt: "Open as the hotel receptionist greeting a guest who just arrived.", icon: "hotel" },
  { id: "taxi", title: "Ordering a taxi", prompt: "Open as the taxi driver asking where to go.", icon: "taxi" },
  { id: "restaurant", title: "Restaurant", prompt: "Open as the waiter ready to take an order.", icon: "restaurant" },
  { id: "doctor", title: "Doctor's Visit", prompt: "Open as the doctor asking about symptoms.", icon: "doctor" },
  { id: "travel", title: "Travel agency", prompt: "Open as the travel agent ready to plan a trip.", icon: "travel" },
  { id: "shopping", title: "Shopping", prompt: "Open as the shop assistant offering help.", icon: "shopping" },
  { id: "interview", title: "Job interview", prompt: "Open as the interviewer with a strong opening question.", icon: "interview" },
  { id: "emergency", title: "Emergency situation", prompt: "Open as the emergency operator asking what happened.", icon: "emergency" },
  { id: "daily", title: "Daily conversation", prompt: "Open a natural everyday conversation as a friend.", icon: "daily" },
  { id: "philosophy", title: "Philosophy", prompt: "Open with a vivid philosophical question or scene.", icon: "philosophy" },
  { id: "ideology", title: "Ideology", prompt: "Open by inviting the learner to name an ideology or worldview to explore.", icon: "ideology" },
  { id: "history", title: "History", prompt: "Open as a history guide asking which era, battle, or figure to dive into.", icon: "history" },
  { id: "psychology", title: "Psychology", prompt: "Open with a sharp psychology question about mind or habits.", icon: "psychology" },
  { id: "power", title: "Power & authority", prompt: "Open with a clear question about power, leadership, or control.", icon: "power" },
  { id: "motivation", title: "Success & motivation", prompt: "Open as an energetic coach with a motivating question.", icon: "motivation" },
  { id: "engineering", title: "Engineering & coding", prompt: "Open as a senior engineering mentor asking what they want to build.", icon: "engineering" },
  {
    id: "napoleon",
    title: "Napoleon",
    prompt: "Open in character as Napoleon Bonaparte with a vivid, in-world first line — then invite the learner to speak.",
    characterBrief:
      "Napoleon Bonaparte — Emperor of the French. Deep historical immersion: campaigns, politics, Code, marshals, Josephine, Russia, Waterloo, St Helena.",
    icon: "napoleon",
  },
];

type Bubble = {
  id: string;
  role: "assistant" | "user";
  text: string;
  showTranslation?: boolean;
  translation?: string | null;
  translating?: boolean;
  isError?: boolean;
  /** Reveal with keyboard-style typewriter (assistant only). */
  typing?: boolean;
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

async function fetchRoleplayReply(body: Record<string, unknown>, attempts = 3): Promise<string> {
  let lastError = "AI yanıt veremedi.";
  for (let i = 0; i < attempts; i += 1) {
    try {
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as { answer?: string; error?: string };
      if (response.ok && data.answer?.trim()) return data.answer.trim();
      lastError = data.error || lastError;
      if (response.status === 401) throw new Error(lastError);
    } catch (error) {
      if (error instanceof Error && /oturum/i.test(error.message)) throw error;
      lastError = error instanceof Error ? error.message : lastError;
    }
    await new Promise((r) => setTimeout(r, 600 * (i + 1)));
  }
  throw new Error(lastError);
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
    daily: "#26A69A",
    philosophy: "#7E57C2",
    ideology: "#546E7A",
    history: "#8D6E63",
    psychology: "#42A5F5",
    power: "#C62828",
    motivation: "#FB8C00",
    engineering: "#00897B",
    napoleon: "#6D4C41",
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
    daily: "💬",
    philosophy: "🧠",
    ideology: "🏛️",
    history: "📜",
    psychology: "🧩",
    power: "♟️",
    motivation: "🔥",
    engineering: "💻",
    napoleon: "⚔️",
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
  const tr = language === "tr";
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [customOpen, setCustomOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customBrief, setCustomBrief] = useState("");
  const [typeTick, setTypeTick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollTickRef = useRef(0);
  const typingBusy = bubbles.some((b) => b.typing);

  const scenarioTitles: Record<string, { tr: string; en: string }> = {
    hotel: { tr: "Otel", en: "Hotel" },
    taxi: { tr: "Taksi çağırma", en: "Ordering a taxi" },
    restaurant: { tr: "Restoran", en: "Restaurant" },
    doctor: { tr: "Doktor ziyareti", en: "Doctor's Visit" },
    travel: { tr: "Seyahat acentesi", en: "Travel agency" },
    shopping: { tr: "Alışveriş", en: "Shopping" },
    interview: { tr: "İş görüşmesi", en: "Job interview" },
    emergency: { tr: "Acil durum", en: "Emergency situation" },
    daily: { tr: "Günlük konuşma", en: "Daily conversation" },
    philosophy: { tr: "Felsefe", en: "Philosophy" },
    ideology: { tr: "İdeoloji", en: "Ideology" },
    history: { tr: "Tarih", en: "History" },
    psychology: { tr: "Psikoloji", en: "Psychology" },
    power: { tr: "Güç & iktidar", en: "Power & authority" },
    motivation: { tr: "Başarı, azim, motivasyon", en: "Success & motivation" },
    engineering: { tr: "Mühendislik & yazılım", en: "Engineering & coding" },
    napoleon: { tr: "Napolyon", en: "Napoleon" },
    custom: { tr: "Özel roleplay", en: "Custom roleplay" },
  };

  useEffect(() => {
    if (scenario && !loading && !typingBusy) inputRef.current?.focus();
  }, [scenario, loading, typingBusy]);

  function finishTyping(id: string) {
    setBubbles((items) =>
      items.map((item) => (item.id === id ? { ...item, typing: false } : item)),
    );
  }

  async function start(item: Scenario) {
    setScenario(item);
    setBubbles([]);
    setLoading(true);
    try {
      const answer = await fetchRoleplayReply({
        mode: "roleplay",
        scenario: item.id,
        characterBrief: item.characterBrief,
        message: item.prompt,
        cards,
        nativeLanguage,
        targetLanguage,
      });
      setBubbles([{ id: `a-${Date.now()}`, role: "assistant", text: answer, typing: true }]);
    } catch (error) {
      setBubbles([
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: error instanceof Error ? error.message : tr ? "Roleplay başlatılamadı." : "Could not start roleplay.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function startCustom(event: FormEvent) {
    event.preventDefault();
    const brief = customBrief.trim();
    if (!brief) return;
    const title = customTitle.trim() || (tr ? "Özel roleplay" : "Custom roleplay");
    setCustomOpen(false);
    void start({
      id: "custom",
      title,
      icon: "plus",
      characterBrief: brief,
      prompt: `You are fully immersed as described in the learner's brief. Open the scene vividly in character, then invite them to speak. Brief:\n${brief}`,
    });
    setCustomTitle("");
    setCustomBrief("");
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!scenario || !input.trim() || loading || typingBusy) return;
    const message = input.trim();
    setInput("");
    const history = bubbles
      .filter((b) => !b.isError)
      .map((item) => ({ role: item.role, content: item.text }));
    setBubbles((items) => [...items, { id: `u-${Date.now()}`, role: "user", text: message }]);
    setLoading(true);
    try {
      const answer = await fetchRoleplayReply({
        mode: "roleplay",
        scenario: scenario.id,
        characterBrief: scenario.characterBrief,
        message,
        cards,
        history,
        nativeLanguage,
        targetLanguage,
      });
      setBubbles((items) => [
        ...items,
        { id: `a-${Date.now()}`, role: "assistant", text: answer, typing: true },
      ]);
    } catch (error) {
      setBubbles((items) => [
        ...items,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: error instanceof Error ? error.message : tr ? "AI yanıt vermedi." : "AI did not reply.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function retryLast() {
    if (!scenario || loading || typingBusy) return;
    const clean = bubbles.filter((b) => !b.isError);
    const lastUser = [...clean].reverse().find((b) => b.role === "user");
    setBubbles(clean);
    setLoading(true);
    try {
      if (!lastUser) {
        await start(scenario);
        return;
      }
      const history = clean
        .filter((b) => b.id !== lastUser.id)
        .map((item) => ({ role: item.role, content: item.text }));
      const answer = await fetchRoleplayReply({
        mode: "roleplay",
        scenario: scenario.id,
        characterBrief: scenario.characterBrief,
        message: lastUser.text,
        cards,
        history,
        nativeLanguage,
        targetLanguage,
      });
      setBubbles((items) => [
        ...items.filter((b) => !b.isError),
        { id: `a-${Date.now()}`, role: "assistant", text: answer, typing: true },
      ]);
    } catch (error) {
      setBubbles((items) => [
        ...items.filter((b) => !b.isError),
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: error instanceof Error ? error.message : tr ? "AI yanıt vermedi." : "AI did not reply.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  if (!scenario) {
    return (
      <div className="mx-auto max-w-md space-y-3 pb-6">
        <header className="-mx-3 mb-1 flex items-center justify-between bg-white px-3 py-3 shadow-sm">
          <Link href="/practice" aria-label="Geri" className="text-[#555]">
            <ArrowLeft size={22} />
          </Link>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">ROLEPLAY</h1>
          <span className="w-5" />
        </header>

        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className="flex w-full flex-col items-center gap-3 rounded-[16px] bg-white px-4 py-8 shadow-soft transition active:scale-[.99]"
        >
          <ScenarioIcon type="plus" />
          <span className="text-[16px] font-bold text-[#333]">{t(language, "createRoleplay")}</span>
          <span className="max-w-xs text-center text-[12px] leading-4 text-[#8A9199]">
            {tr
              ? "Kimle konuşacağını yaz — Napolyon derinliği kadar detaylı olsun."
              : "Describe who you'll talk to — as deep as Napoleon immersion."}
          </span>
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

        {customOpen && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/35 p-3 sm:items-center">
            <form
              onSubmit={startCustom}
              className="w-full max-w-md rounded-[20px] bg-white p-4 shadow-xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={18} className="text-[#00AEEF]" />
                  <h2 className="text-[16px] font-bold text-[#2F343A]">
                    {tr ? "Kendi roleplay’in" : "Your roleplay"}
                  </h2>
                </div>
                <button type="button" onClick={() => setCustomOpen(false)} className="text-[#888]" aria-label="Close">
                  <X size={20} />
                </button>
              </div>
              <label className="mb-3 block">
                <span className="mb-1 block text-[12px] font-semibold text-[#6B7280]">
                  {tr ? "Başlık (isteğe bağlı)" : "Title (optional)"}
                </span>
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={tr ? "ör. Cleopatra, Sherlock…" : "e.g. Cleopatra, Sherlock…"}
                  className="h-11 w-full rounded-xl border border-[#E3E8EF] bg-[#F8FAFC] px-3 text-[14px] outline-none focus:border-[#00AEEF]"
                />
              </label>
              <label className="mb-4 block">
                <span className="mb-1 block text-[12px] font-semibold text-[#6B7280]">
                  {tr ? "Kim / hangi sahne?" : "Who / what scene?"}
                </span>
                <textarea
                  value={customBrief}
                  onChange={(e) => setCustomBrief(e.target.value)}
                  required
                  rows={4}
                  placeholder={
                    tr
                      ? "ör. Sen Cleopatra’sın. İskenderiye’de, Roma siyaseti ve Nil ticareti hakkında derin konuş…"
                      : "e.g. You are Cleopatra in Alexandria — deep talk on Rome, Nile trade, intrigue…"
                  }
                  className="w-full resize-none rounded-xl border border-[#E3E8EF] bg-[#F8FAFC] px-3 py-2.5 text-[14px] leading-5 outline-none focus:border-[#00AEEF]"
                />
              </label>
              <button
                type="submit"
                disabled={!customBrief.trim()}
                className="duo-btn w-full disabled:opacity-50"
              >
                {tr ? "Sahneyi başlat" : "Start scene"}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  const titleLabel = scenario.id === "custom"
    ? scenario.title
    : scenarioTitles[scenario.id]?.[language] || scenario.title;

  return (
    <PracticeChatShell
      title="ROLEPLAY"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">🎭</span>}
      autoScrollKey={`${bubbles.length}-${loading ? "1" : "0"}-${typeTick}`}
      footer={(
        <form onSubmit={send} className="flex items-end gap-2 px-3 pt-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t(language, "yourReply")}
            disabled={loading || typingBusy}
            className="min-h-11 flex-1 rounded-2xl border border-[#E3E8EF] bg-[#F8FAFC] px-4 py-2.5 text-[14px] outline-none focus:border-[#00AEEF] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || typingBusy || !input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00AEEF] text-white shadow-sm transition active:scale-95 disabled:opacity-45"
          >
            {loading ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
      )}
    >
      <div className="sticky top-0 z-[1] -mx-1 mb-1 flex items-center justify-between rounded-xl bg-[#F5F7FA]/90 px-1 py-1 backdrop-blur-sm">
        <p className="truncate text-[12px] font-semibold uppercase tracking-wide text-[#8A9199]">
          {titleLabel}
        </p>
        <button
          type="button"
          onClick={() => {
            setScenario(null);
            setBubbles([]);
          }}
          className="shrink-0 text-[12px] font-semibold text-[#00AEEF]"
        >
          {t(language, "change")}
        </button>
      </div>

      {bubbles.map((bubble) =>
        bubble.role === "user" ? (
          <div key={bubble.id} className="flex justify-end">
            <div className="max-w-[85%] rounded-[18px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[14px] leading-6 text-[#1A1A1A]">
              {bubble.text}
            </div>
          </div>
        ) : (
          <div key={bubble.id} className="flex items-start gap-2">
            <MammothAvatar />
            <div
              className={`max-w-[85%] overflow-hidden rounded-[18px] rounded-bl-md shadow-soft ${
                bubble.isError ? "bg-[#FFF5F5] ring-1 ring-[#FFCDD2]" : "bg-white"
              }`}
            >
              <div className="px-3.5 py-3">
                {bubble.isError ? (
                  <p className="whitespace-pre-wrap text-[14px] leading-6 text-[#2F343A]">{bubble.text}</p>
                ) : (
                  <RoleplayTypewriter
                    text={bubble.text}
                    active={Boolean(bubble.typing)}
                    onDone={() => {
                      finishTyping(bubble.id);
                      setTypeTick((n) => n + 1);
                    }}
                    onTick={() => {
                      scrollTickRef.current += 1;
                      if (scrollTickRef.current % 4 === 0) setTypeTick((n) => n + 1);
                    }}
                  />
                )}
                {bubble.isError ? (
                  <button
                    type="button"
                    onClick={() => void retryLast()}
                    className="mt-2 text-[12px] font-semibold text-[#00AEEF]"
                  >
                    {tr ? "Tekrar dene" : "Retry"}
                  </button>
                ) : !bubble.typing ? (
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
                ) : null}
              </div>
              {bubble.showTranslation && !bubble.translating && !bubble.isError && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] leading-5 text-[#555]">
                  {bubble.translation || (tr ? "Çeviri bulunamadı." : "No translation.")}
                </div>
              )}
            </div>
          </div>
        ),
      )}

      {loading && (
        <div className="flex items-start gap-2">
          <MammothAvatar />
          <div
            className="flex items-center gap-1.5 rounded-[18px] rounded-bl-md bg-white px-4 py-3.5 shadow-soft"
            aria-label={tr ? "Yazıyor" : "Typing"}
          >
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
          </div>
        </div>
      )}
    </PracticeChatShell>
  );
}
