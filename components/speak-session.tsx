"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, Mic } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { RoleplayTypewriter } from "@/components/roleplay-typewriter";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet, softShuffle } from "@/lib/practice-priority";

type SpeakSuggestion = { en: string; tr: string };
type SpeakRound = {
  prompt: string;
  promptTr: string;
  suggestions: SpeakSuggestion[];
};

function fallbackRound(cards: PracticeCard[], excludePrompt?: string): SpeakRound {
  const pool = softShuffle(cards.filter((c) => c.target.trim()));
  const primary = pool.find((c) => c.target !== excludePrompt) || pool[0] || cards[0];
  const secondary = pool.find((c) => c.id !== primary?.id) || primary;
  const target = primary?.target?.trim() || "this";
  const prompt = `What's your favorite thing about "${target}"?`;
  const promptTr = `"${target}" hakkında en sevdiğin şey nedir?`;
  const s1En =
    primary?.example?.trim() || `I really love talking about ${target}.`;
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
    promptTr,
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

async function ensureMicPermission(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return true;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch {
    return false;
  }
}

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
  const [promptReady, setPromptReady] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [answered, setAnswered] = useState(false);
  const [roundKey, setRoundKey] = useState(0);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const excludePromptRef = useRef("");
  const handledFinalRef = useRef(false);
  const wantListenRef = useRef(false);
  const finalBufferRef = useRef("");
  const restartCountRef = useRef(0);

  const stopListening = useCallback(() => {
    wantListenRef.current = false;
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
      setPromptReady(false);
      setInterim("");
      setFinalText("");
      setAnswered(false);
      handledFinalRef.current = false;
      finalBufferRef.current = "";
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
        const data = (await res.json()) as SpeakRound & { prompt_tr?: string };
        if (!data?.prompt || !Array.isArray(data.suggestions) || data.suggestions.length < 2) {
          throw new Error("invalid payload");
        }
        const next: SpeakRound = {
          prompt: data.prompt.trim(),
          promptTr: String(data.promptTr || data.prompt_tr || "").trim() || data.prompt.trim(),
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
    wantListenRef.current = false;
    setFinalText(clean);
    setInterim("");
    setAnswered(true);
    setListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    flash(t(language, "speakNice"));
  }

  async function startListening() {
    if (answered || loading || !promptReady) return;
    if (listening) {
      // Manual stop: keep whatever we heard so far.
      const buffered = (finalBufferRef.current || interim).trim();
      stopListening();
      if (buffered) acceptAnswer(buffered);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      flash(t(language, "speakMicUnsupported"));
      return;
    }

    const allowed = await ensureMicPermission();
    if (!allowed) {
      flash(t(language, "speakMicUnsupported"));
      return;
    }

    handledFinalRef.current = false;
    finalBufferRef.current = "";
    restartCountRef.current = 0;
    setInterim("");
    setFinalText("");
    wantListenRef.current = true;

    const bindRecognition = (recognition: BrowserSpeechRecognition) => {
      recognition.lang = "en-US";
      recognition.interimResults = true;
      // continuous helps PC mics that pause briefly mid-sentence
      recognition.continuous = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
        let interimText = "";
        let finalChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const piece = result[0]?.transcript || "";
          if (result.isFinal) finalChunk += `${piece} `;
          else interimText += piece;
        }
        if (finalChunk.trim()) {
          finalBufferRef.current = `${finalBufferRef.current} ${finalChunk}`.replace(/\s+/g, " ").trim();
        }
        const live = `${finalBufferRef.current}${interimText ? ` ${interimText}` : ""}`.trim();
        setInterim(live);
        // Auto-accept after a solid final phrase when continuous is on and user paused.
        if (finalChunk.trim() && !interimText && finalBufferRef.current.split(/\s+/).length >= 3) {
          window.setTimeout(() => {
            if (!wantListenRef.current || handledFinalRef.current) return;
            if (finalBufferRef.current.trim()) acceptAnswer(finalBufferRef.current);
          }, 900);
        }
      };

      recognition.onerror = (event) => {
        const err = event?.error || "";
        if (err === "aborted") return;
        if (err === "no-speech" && wantListenRef.current && restartCountRef.current < 4) {
          // Stay listening — Chrome fires no-speech when the user hasn't started yet.
          return;
        }
        setListening(false);
        recognitionRef.current = null;
        wantListenRef.current = false;
        if (err === "not-allowed" || err === "service-not-allowed") {
          flash(t(language, "speakMicUnsupported"));
          return;
        }
        if (finalBufferRef.current.trim()) {
          acceptAnswer(finalBufferRef.current);
        } else {
          flash(t(language, "speakTryAgain"));
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (wantListenRef.current && !handledFinalRef.current && restartCountRef.current < 4) {
          restartCountRef.current += 1;
          try {
            const again = new Ctor();
            bindRecognition(again);
            again.start();
            return;
          } catch {
            /* fall through */
          }
        }
        setListening(false);
        if (!handledFinalRef.current && finalBufferRef.current.trim()) {
          acceptAnswer(finalBufferRef.current);
        } else if (wantListenRef.current && !handledFinalRef.current) {
          wantListenRef.current = false;
          flash(t(language, "speakTryAgain"));
        }
      };
    };

    try {
      const recognition = new Ctor();
      bindRecognition(recognition);
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      wantListenRef.current = false;
      flash(t(language, "speakTryAgain"));
    }
  }

  function applySuggestion(text: string) {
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

  const displayTranscript = finalText || interim;

  return (
    <PracticeChatShell
      title="SPEAK"
      badge={
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
          <Mic size={15} />
        </span>
      }
      autoScrollKey={`${roundKey}-${answered}-${displayTranscript}-${promptReady}`}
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
              disabled={loading || !promptReady}
              onClick={() => void startListening()}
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
          <div className="flex items-center gap-1.5 rounded-[18px] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2.5">
            <MammothAvatar size={44} />
            <div className="min-w-0 max-w-[82%] overflow-hidden rounded-[18px] bg-white shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
              <div className="px-3.5 py-3">
                <RoleplayTypewriter
                  key={`${roundKey}-${round.prompt}`}
                  text={round.prompt}
                  active
                  className="text-[16px] leading-6 text-[#333]"
                  onDone={() => setPromptReady(true)}
                />
                {promptReady ? (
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
                ) : null}
              </div>
              {showTranslation && promptReady ? (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] leading-5 text-[#555]">
                  {round.promptTr}
                </div>
              ) : null}
            </div>
          </div>

          {finalText ? (
            <div className="flex justify-end">
              <div className="max-w-[82%] rounded-[18px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[15px] leading-6 text-[#333] shadow-sm">
                {finalText}
              </div>
            </div>
          ) : null}

          {promptReady ? (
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
                    onClick={() => applySuggestion(suggestion.en)}
                    className="w-full rounded-[16px] bg-white px-4 py-3.5 text-center shadow-[0_2px_10px_rgba(38,50,56,0.07)] transition active:scale-[0.99] disabled:opacity-70"
                  >
                    <p className="text-[15px] font-medium leading-6 text-[#333]">{suggestion.en}</p>
                    <p className="mt-1.5 text-[13px] leading-5 text-[#9AA3AD]">{suggestion.tr}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </PracticeChatShell>
  );
}
