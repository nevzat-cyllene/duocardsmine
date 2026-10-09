"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, Mic } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet, softShuffle } from "@/lib/practice-priority";

type SpeakSuggestion = { en: string; tr: string };
type SpeakRound = {
  prompt: string;
  suggestions: SpeakSuggestion[];
};

function fallbackRound(cards: PracticeCard[], excludePrompt?: string): SpeakRound {
  const pool = softShuffle(cards.filter((c) => c.target.trim()));
  const primary = pool.find((c) => c.target !== excludePrompt) || pool[0] || cards[0];
  const secondary = pool.find((c) => c.id !== primary?.id) || primary;
  const target = primary?.target?.trim() || "this";
  const prompt = `What's your favorite thing about "${target}"?`;
  const s1En =
    primary?.example?.trim() ||
    `I really love talking about ${target}.`;
  const s1Tr =
    primary?.example_translation?.trim() ||
    primary?.translation?.trim() ||
    s1En;
  const s2En =
    secondary?.example?.trim() && secondary.id !== primary?.id
      ? secondary.example.trim()
      : `My favorite is definitely ${secondary?.target || target}.`;
  const s2Tr =
    secondary?.example_translation?.trim() ||
    secondary?.translation?.trim() ||
    s2En;
  return {
    prompt,
    suggestions: [
      { en: s1En, tr: s1Tr },
      { en: s2En, tr: s2Tr },
    ],
  };
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type BrowserSpeechRecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  } & ArrayLike<{ transcript: string }>>;
};

export function SpeakSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const { flash } = useSaveToast();
  const queue = useMemo(
    () => pickPracticeSet(cards, Math.min(20, cards.length), { bandMultiplier: 2.4 }),
    [cards],
  );

  const [round, setRound] = useState<SpeakRound | null>(null);
  const [loading, setLoading] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [answered, setAnswered] = useState(false);
  const [roundKey, setRoundKey] = useState(0);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const excludePromptRef = useRef("");
  const handledFinalRef = useRef(false);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    try {
      rec?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
  }, []);

  const loadRound = useCallback(
    async (excludePrompt?: string) => {
      setLoading(true);
      setShowTranslation(false);
      setInterim("");
      setFinalText("");
      setAnswered(false);
      handledFinalRef.current = false;
      stopListening();

      const seed = queue.slice(0, 10);
      if (!seed.length) {
        setRound(null);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch("/api/ai/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nativeLanguage: language === "tr" ? "tr" : "en",
            excludePrompt: excludePrompt || "",
            cards: seed.map((card) => ({
              target: card.target,
              translation: card.translation,
              example: card.example,
              example_translation: card.example_translation,
            })),
          }),
        });
        if (!res.ok) throw new Error("speak api failed");
        const data = (await res.json()) as SpeakRound;
        if (!data?.prompt || !Array.isArray(data.suggestions) || data.suggestions.length < 2) {
          throw new Error("invalid payload");
        }
        const next: SpeakRound = {
          prompt: data.prompt.trim(),
          suggestions: data.suggestions.slice(0, 2).map((s) => ({
            en: String(s.en || "").trim(),
            tr: String(s.tr || s.en || "").trim(),
          })),
        };
        excludePromptRef.current = next.prompt;
        setRound(next);
      } catch {
        const next = fallbackRound(seed, excludePrompt);
        excludePromptRef.current = next.prompt;
        setRound(next);
      } finally {
        setLoading(false);
      }
    },
    [language, queue, stopListening],
  );

  useEffect(() => {
    void loadRound();
    return () => stopListening();
  }, [loadRound, stopListening]);

  function acceptAnswer(text: string) {
    const clean = text.trim();
    if (!clean || handledFinalRef.current) return;
    handledFinalRef.current = true;
    setFinalText(clean);
    setInterim("");
    setAnswered(true);
    setListening(false);
    flash(t(language, "speakNice"));
  }

  function startListening() {
    if (answered || loading) return;
    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      flash(t(language, "speakMicUnsupported"));
      return;
    }

    handledFinalRef.current = false;
    setInterim("");
    setFinalText("");

    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    setListening(true);

    recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let interimText = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript || "";
        if (result.isFinal) finalChunk += piece;
        else interimText += piece;
      }
      if (interimText) setInterim(interimText);
      if (finalChunk.trim()) acceptAnswer(finalChunk);
    };

    recognition.onerror = (event) => {
      setListening(false);
      recognitionRef.current = null;
      if (event?.error === "not-allowed" || event?.error === "service-not-allowed") {
        flash(t(language, "speakMicUnsupported"));
      }
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
      flash(t(language, "speakTryAgain"));
    }
  }

  function useSuggestion(text: string) {
    if (answered || loading) return;
    stopListening();
    acceptAnswer(text);
  }

  function goNext() {
    setRoundKey((k) => k + 1);
    void loadRound(excludePromptRef.current);
  }

  if (!queue.length) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "practice")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">SPEAK</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "addWordsFirst")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">
            {t(language, "addWordCta")}
          </Link>
        </div>
      </div>
    );
  }

  const liveLine = interim || (listening ? "" : "");
  const displayTranscript = finalText || liveLine;

  return (
    <PracticeChatShell
      title="SPEAK"
      badge={
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
          <Mic size={15} />
        </span>
      }
      autoScrollKey={`${roundKey}-${answered}-${displayTranscript}`}
      footerClassName="z-10 shrink-0 bg-transparent pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      footer={
        <div className="flex flex-col items-center gap-3 px-4 pb-4 pt-3">
          <p
            className={`min-h-[1.25rem] max-w-[90%] text-center text-[13px] leading-5 ${
              finalText ? "font-medium text-[#333]" : "text-[#9AA3AD]"
            }`}
          >
            {displayTranscript ||
              (listening ? t(language, "speakListening") : t(language, "speakTapMic"))}
          </p>

          {answered ? (
            <button type="button" onClick={goNext} className="duo-btn !h-12 w-full max-w-xs">
              {t(language, "speakNext")}
            </button>
          ) : (
            <button
              type="button"
              aria-label={listening ? "Stop listening" : "Start listening"}
              aria-pressed={listening}
              disabled={loading}
              onClick={startListening}
              className={`speak-mic-btn flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#42A5F5] text-white shadow-[0_8px_24px_rgba(66,165,245,0.45)] transition active:scale-95 disabled:opacity-50 ${
                listening ? "speak-mic-listening" : ""
              }`}
            >
              <Mic size={32} strokeWidth={2.2} />
            </button>
          )}
        </div>
      }
    >
      {loading || !round ? (
        <div className="flex items-start gap-2.5">
          <MammothAvatar size={44} />
          <div className="rounded-[18px] bg-white px-4 py-3.5 text-[14px] text-[#9AA3AD] shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
            {t(language, "speakLoading")}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2.5">
            <MammothAvatar size={44} />
            <div className="min-w-0 max-w-[82%] overflow-hidden rounded-[18px] bg-white shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
              <div className="px-3.5 py-3">
                <p className="text-[16px] leading-6 text-[#333]">{round.prompt}</p>
                <div className="mt-2.5 flex items-center gap-3 text-[#64B5F6]">
                  <SpeakButton text={round.prompt} size={18} />
                  <button
                    type="button"
                    aria-label="Translate"
                    onClick={() => setShowTranslation((v) => !v)}
                    className="transition active:scale-90"
                  >
                    <Languages size={18} strokeWidth={2} />
                  </button>
                </div>
              </div>
              {showTranslation && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] leading-5 text-[#555]">
                  {language === "tr"
                    ? "Bu soruya İngilizce konuşarak cevap ver."
                    : "Answer this question by speaking in English."}
                </div>
              )}
            </div>
          </div>

          {finalText ? (
            <div className="flex justify-end">
              <div className="max-w-[82%] rounded-[18px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[15px] leading-6 text-[#333] shadow-sm">
                {finalText}
              </div>
            </div>
          ) : null}

          <div className="pt-2">
            <p className="mb-2 text-right text-[11px] font-semibold tracking-[0.06em] text-[#B0B8C1]">
              {t(language, "youCanSay")}
            </p>
            <div className="space-y-2.5">
              {round.suggestions.map((suggestion) => (
                <button
                  key={suggestion.en}
                  type="button"
                  disabled={answered}
                  onClick={() => useSuggestion(suggestion.en)}
                  className="w-full rounded-[16px] bg-white px-4 py-3.5 text-center shadow-[0_2px_10px_rgba(38,50,56,0.07)] transition active:scale-[0.99] disabled:opacity-70"
                >
                  <p className="text-[15px] font-medium leading-6 text-[#333]">{suggestion.en}</p>
                  <p className="mt-1.5 text-[13px] leading-5 text-[#9AA3AD]">{suggestion.tr}</p>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </PracticeChatShell>
  );
}
