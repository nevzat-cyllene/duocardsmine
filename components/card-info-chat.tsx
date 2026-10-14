"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info, Languages, Mic, Send, Settings } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { writeFocusCard } from "@/lib/focus-card";
import { t } from "@/lib/i18n";
import type { LearnCard } from "@/lib/learn-types";

type Bubble = {
  id: string;
  role: "assistant" | "user";
  text: string;
  translation?: string | null;
  showTranslation?: boolean;
};

type ChatIntent = "synonyms" | "meaning" | "examples" | "origin" | "teach" | "free";

type Suggestion = {
  id: ChatIntent;
  en: string;
  tr: string;
  prompt: string;
};

const SUGGESTIONS: Suggestion[] = [
  {
    id: "synonyms",
    en: "Suggest me synonyms",
    tr: "Bana eş anlamlılar öner",
    prompt: "Suggest natural synonyms for this card word, with a short note on nuance for each.",
  },
  {
    id: "meaning",
    en: "Explain meaning",
    tr: "Anlamını açıkla",
    prompt: "Explain the meaning of this card clearly for a language learner, with simple Turkish explanation and one English paraphrase.",
  },
  {
    id: "examples",
    en: "Write down examples of usage",
    tr: "Kullanım örneklerini yaz",
    prompt: "Write 3 natural example sentences using this card word, each with a short translation.",
  },
  {
    id: "origin",
    en: "What is the word's origin?",
    tr: "Kelimenin kökeni nedir?",
    prompt: "Explain the word's origin / etymology briefly if known; if unsure, say so and give related word-family notes instead.",
  },
  {
    id: "teach",
    en: "Teach me something about it",
    tr: "Bu kelime hakkında bir şey öğret",
    prompt: "Teach me one useful, memorable tip about this word — collocation, register, or a common mistake to avoid.",
  },
];

/** Plain text — no bold/color target emphasis in chat bubbles. */
function renderBubbleText(text: string) {
  return text;
}

async function translateToTr(text: string) {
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

export function CardInfoChat({
  cardId,
  target,
  translation,
  learnCard,
  onClose,
}: {
  cardId: string;
  target: string;
  translation: string | null;
  /** When opened from learn overlay, closing is instant (no route). */
  learnCard?: LearnCard | null;
  onClose?: () => void;
}) {
  const router = useRouter();
  const { language, targetLanguage } = useLanguage();
  const endRef = useRef<HTMLDivElement | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [suggestionsVisible, setSuggestionsVisible] = useState(true);

  const introEn = useMemo(
    () => `I see that you're learning the card '${target}', do you want to know more about it?`,
    [target],
  );
  const introTr = useMemo(
    () =>
      translation
        ? `'${target}' (${translation}) kartını öğreniyorsun; daha fazla bilmek ister misin?`
        : `'${target}' kartını öğreniyorsun; daha fazla bilmek ister misin?`,
    [target, translation],
  );

  const [bubbles, setBubbles] = useState<Bubble[]>(() => [
    {
      id: "intro",
      role: "assistant",
      text: introEn,
      translation: introTr,
    },
  ]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [bubbles.length, loading, suggestionsVisible]);

  function leave() {
    if (onClose) {
      onClose();
      return;
    }
    // Deep-link /cards/[id]: seed focus so /learn paints the same card instantly.
    if (learnCard?.id) writeFocusCard(learnCard);
    else {
      writeFocusCard({
        id: cardId,
        target,
        translation,
        definition: null,
        example: null,
        example_translation: null,
        phonetic: null,
        image_url: null,
        synonyms: null,
        usage_note: null,
        progress: { state: "NEW", review_box: 0, due_at: null },
      });
    }
    router.replace(`/learn?card=${encodeURIComponent(cardId)}`);
  }

  async function ask(message: string, options?: { display?: string; intent?: ChatIntent }) {
    const clean = message.trim();
    if (!clean || loading) return;
    setSuggestionsVisible(false);
    const shown = (options?.display || clean).trim();
    const intent = options?.intent || "free";
    setBubbles((items) => [...items, { id: `u-${Date.now()}`, role: "user", text: shown }]);
    setLoading(true);
    try {
      const cardPayload = learnCard
        ? {
            target: learnCard.target,
            translation: learnCard.translation,
            definition: learnCard.definition,
            example: learnCard.example,
            example_translation: learnCard.example_translation,
            phonetic: learnCard.phonetic,
            synonyms: learnCard.synonyms,
            usage_note: learnCard.usage_note,
          }
        : {
            target,
            translation,
            definition: null,
            example: null,
            example_translation: null,
            phonetic: null,
            synonyms: null,
            usage_note: null,
          };
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardId,
          message: clean,
          intent,
          targetLanguage: targetLanguage || "en",
          card: cardPayload,
        }),
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "AI yanıt veremedi.");
      const reply = String(data.reply || "").trim();
      if (!reply) throw new Error(t(language, "aiNoAnswer"));
      const tr = await translateToTr(reply);
      setBubbles((items) => [
        ...items,
        { id: `a-${Date.now()}`, role: "assistant", text: reply, translation: tr },
      ]);
    } catch (error) {
      setBubbles((items) => [
        ...items,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: error instanceof Error ? error.message : "AI yanıt vermedi.",
          translation: language !== "tr" ? t(language, "aiNoAnswer") : null,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = input;
    setInput("");
    void ask(value, { intent: "free" });
  }

  function startVoice() {
    if (input.trim()) {
      const value = input;
      setInput("");
      void ask(value, { intent: "free" });
      return;
    }
    const SpeechRecognition =
      typeof window !== "undefined"
        ? (window as unknown as {
            SpeechRecognition?: new () => SpeechRecognition;
            webkitSpeechRecognition?: new () => SpeechRecognition;
          }).SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition })
            .webkitSpeechRecognition
        : undefined;
    if (!SpeechRecognition) {
      void ask("Explain this card briefly.", { intent: "meaning", display: "Explain meaning" });
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setListening(false);
      if (transcript) void ask(transcript, { intent: "free" });
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#F5F7FA]">
      <header className="flex shrink-0 items-center justify-between bg-white px-3 py-3 shadow-sm">
        <button
          type="button"
          aria-label="Geri"
          onClick={leave}
          className="flex h-10 w-10 items-center justify-start text-[#555]"
        >
          <ArrowLeft size={22} />
        </button>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#66BB6A] text-white">
            <Info size={15} strokeWidth={2.4} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#555]">INFO</h1>
        </div>
        <button type="button" aria-label="Settings" className="flex h-10 w-10 items-center justify-end text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3 pt-3">
        {bubbles.map((bubble) =>
          bubble.role === "user" ? (
            <div key={bubble.id} className="flex justify-end">
              <div className="max-w-[82%] rounded-[18px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[15px] leading-6 text-[#333] shadow-sm">
                {bubble.text}
              </div>
            </div>
          ) : (
            <div key={bubble.id} className="flex items-start gap-2.5">
              <MammothAvatar size={40} />
              <div className="min-w-0 max-w-[82%] overflow-hidden rounded-[18px] bg-white shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
                <div className="px-3.5 py-3">
                  <p className="prose-sentence whitespace-pre-wrap text-[15px] leading-6 text-[#333]">
                    {renderBubbleText(bubble.text)}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3 text-[#64B5F6]">
                    <SpeakButton text={bubble.text} size={18} />
                    {bubble.translation ? (
                      <button
                        type="button"
                        aria-label="Translate"
                        onClick={() =>
                          setBubbles((items) =>
                            items.map((item) =>
                              item.id === bubble.id
                                ? { ...item, showTranslation: !item.showTranslation }
                                : item,
                            ),
                          )
                        }
                        className="transition active:scale-85"
                      >
                        <Languages size={18} />
                      </button>
                    ) : null}
                  </div>
                </div>
                {bubble.showTranslation && bubble.translation ? (
                  <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] leading-5 text-[#555]">
                    {bubble.translation}
                  </div>
                ) : null}
              </div>
            </div>
          ),
        )}

        {loading ? (
          <div className="flex items-start gap-2.5">
            <MammothAvatar size={40} />
            <div className="rounded-[18px] bg-white px-4 py-3 text-[13px] text-muted shadow-sm">
              …
            </div>
          </div>
        ) : null}

        {suggestionsVisible && !loading ? (
          <div className="-mx-3 overflow-x-auto overscroll-x-contain px-3 pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="mx-auto flex w-max flex-col items-center gap-2.5">
              <div className="flex gap-2.5">
                {SUGGESTIONS.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void ask(item.prompt, { display: item.en, intent: item.id })}
                    className="w-[11.5rem] shrink-0 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-3.5 text-left shadow-sm transition active:scale-[.98]"
                  >
                    <p className="text-[14px] font-medium leading-snug text-[#333]">{item.en}</p>
                    <p className="mt-1.5 text-[12px] leading-snug text-[#9AA3AD]">{item.tr}</p>
                  </button>
                ))}
              </div>
              <div className="flex gap-2.5">
                {SUGGESTIONS.slice(3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void ask(item.prompt, { display: item.en, intent: item.id })}
                    className="w-[11.5rem] shrink-0 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-3.5 text-left shadow-sm transition active:scale-[.98]"
                  >
                    <p className="text-[14px] font-medium leading-snug text-[#333]">{item.en}</p>
                    <p className="mt-1.5 text-[12px] leading-snug text-[#9AA3AD]">{item.tr}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div ref={endRef} />
      </div>

      <form
        onSubmit={onSubmit}
        className="shrink-0 border-t border-[#EEF2F6] bg-[#F5F7FA] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5"
      >
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="type or speak"
            className="h-12 min-w-0 flex-1 rounded-[14px] border border-[#E2E8F0] bg-white px-4 text-[15px] text-[#333] outline-none placeholder:text-[#B0B8C2]"
          />
          <button
            type={input.trim() ? "submit" : "button"}
            onClick={input.trim() ? undefined : startVoice}
            aria-label={input.trim() ? "Send" : "Speak"}
            disabled={loading}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#29B6F6] text-white shadow-sm transition active:scale-95 disabled:opacity-50"
          >
            {input.trim() ? <Send size={18} /> : <Mic size={20} className={listening ? "animate-pulse" : ""} />}
          </button>
        </div>
      </form>
    </div>
  );
}

// Minimal SpeechRecognition typings for browsers that expose webkitSpeechRecognition.
type SpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};
type SpeechRecognitionEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};
