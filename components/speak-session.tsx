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

type SpeakBubble = {
  id: string;
  role: "assistant" | "user";
  text: string;
  translation: string;
  typing?: boolean;
};

function fallbackRound(focus: PracticeCard[], pool: PracticeCard[]): SpeakRound {
  const primary = focus[0] || pool[0];
  const secondary = focus[1] || pool.find((c) => c.id !== primary?.id) || primary;
  const target = primary?.target?.trim() || "this";
  const prompt = `How often do you use "${target}" in daily life?`;
  const promptTr = `Günlük hayatta "${target}" ifadesini ne sıklıkla kullanırsın?`;
  const s1En =
    primary?.example?.trim() || `I try to use ${target} whenever it fits.`;
  const s1Tr =
    primary?.example_translation?.trim() || primary?.translation?.trim() || s1En;
  const s2Target = secondary?.target?.trim() || target;
  const s2En =
    secondary?.example?.trim() || `I also like saying ${s2Target} in short chats.`;
  const s2Tr =
    secondary?.example_translation?.trim() || secondary?.translation?.trim() || s2En;
  return {
    prompt,
    promptTr,
    suggestions: [
      { en: s1En, tr: s1Tr },
      { en: s2En, tr: s2Tr },
    ],
  };
}

function pickFocusCards(queue: PracticeCard[], usedIds: Set<string>, count = 3) {
  if (!queue.length) return [] as PracticeCard[];
  const fresh = queue.filter((c) => !usedIds.has(c.id));
  const source = softShuffle(fresh.length ? fresh : queue);
  return source.slice(0, Math.min(count, source.length));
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

async function translateEnToTr(text: string): Promise<string> {
  try {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, from: "en", to: "tr" }),
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { translation?: string };
    return String(data.translation || "").trim();
  } catch {
    return "";
  }
}

function BubbleActions({
  text,
  onToggleTranslate,
  tone = "assistant",
}: {
  text: string;
  onToggleTranslate: () => void;
  tone?: "assistant" | "user";
}) {
  const icon = tone === "user" ? "text-[#1565C0]" : "text-[#64B5F6]";
  return (
    <div className={`mt-2.5 flex items-center gap-3 ${icon}`}>
      <SpeakButton text={text} size={18} />
      <button
        type="button"
        aria-label="Translate"
        onClick={onToggleTranslate}
        className="transition active:scale-90"
      >
        <Languages size={18} strokeWidth={2} />
      </button>
    </div>
  );
}

export function SpeakSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const { flash } = useSaveToast();
  const queue = useMemo(
    () => pickPracticeSet(cards, Math.min(20, cards.length), { bandMultiplier: 2.4 }),
    [cards],
  );

  const [bubbles, setBubbles] = useState<SpeakBubble[]>([]);
  const [suggestions, setSuggestions] = useState<SpeakSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [awaitingAi, setAwaitingAi] = useState(false);
  const [promptReady, setPromptReady] = useState(false);
  const [openTr, setOpenTr] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const excludePromptRef = useRef("");
  const handledFinalRef = useRef(false);
  const wantListenRef = useRef(false);
  const finalBufferRef = useRef("");
  const restartCountRef = useRef(0);
  const bubblesRef = useRef<SpeakBubble[]>([]);
  const acceptingRef = useRef(false);
  const usedFocusIdsRef = useRef<Set<string>>(new Set());
  bubblesRef.current = bubbles;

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

  const fetchRound = useCallback(
    async (opts?: { lastAnswer?: string; excludePrompt?: string }) => {
      const seed = queue.slice(0, 12);
      if (!seed.length) return null;

      // Rotate recent study cards so SPEAK keeps drilling latest words/structures.
      if (usedFocusIdsRef.current.size >= Math.max(1, seed.length - 1)) {
        usedFocusIdsRef.current = new Set();
      }
      const focus = pickFocusCards(seed, usedFocusIdsRef.current, 3);
      focus.forEach((card) => usedFocusIdsRef.current.add(card.id));

      const history = bubblesRef.current.slice(-10).map((b) => ({
        role: b.role === "assistant" ? "assistant" : "user",
        content: b.text,
      }));

      const cardPayload = (card: PracticeCard) => ({
        target: card.target,
        translation: card.translation,
        example: card.example,
        example_translation: card.example_translation,
      });

      try {
        const res = await fetch("/api/ai/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nativeLanguage: language === "tr" ? "tr" : "en",
            excludePrompt: opts?.excludePrompt || excludePromptRef.current || "",
            lastAnswer: opts?.lastAnswer || "",
            history,
            focusCards: focus.map(cardPayload),
            cards: seed.map(cardPayload),
          }),
        });
        if (!res.ok) throw new Error("speak api failed");
        const data = (await res.json()) as SpeakRound & { prompt_tr?: string };
        if (!data?.prompt || !Array.isArray(data.suggestions) || data.suggestions.length < 2) {
          throw new Error("invalid payload");
        }
        return {
          prompt: data.prompt.trim(),
          promptTr: String(data.promptTr || data.prompt_tr || "").trim() || data.prompt.trim(),
          suggestions: data.suggestions.slice(0, 2).map((s) => ({
            en: String(s.en || "").trim(),
            tr: String(s.tr || s.en || "").trim(),
          })),
        } satisfies SpeakRound;
      } catch {
        return fallbackRound(focus, seed);
      }
    },
    [language, queue],
  );

  const appendAssistant = useCallback((round: SpeakRound) => {
    excludePromptRef.current = round.prompt;
    setSuggestions(round.suggestions);
    setPromptReady(false);
    setBubbles((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: round.prompt,
        translation: round.promptTr,
        typing: true,
      },
    ]);
  }, []);

  const startConversation = useCallback(async () => {
    setLoading(true);
    setBubbles([]);
    setSuggestions([]);
    setPromptReady(false);
    setInterim("");
    usedFocusIdsRef.current = new Set();
    stopListening();
    const round = await fetchRound();
    setLoading(false);
    if (round) appendAssistant(round);
  }, [appendAssistant, fetchRound, stopListening]);

  useEffect(() => {
    void startConversation();
    return () => stopListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once per cards queue identity
  }, [queue]);

  const continueAfterAnswer = useCallback(
    async (answer: string) => {
      setAwaitingAi(true);
      setSuggestions([]);
      setPromptReady(false);
      const round = await fetchRound({
        lastAnswer: answer,
        excludePrompt: excludePromptRef.current,
      });
      setAwaitingAi(false);
      if (round) appendAssistant(round);
    },
    [appendAssistant, fetchRound],
  );

  const acceptAnswer = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || handledFinalRef.current || acceptingRef.current) return;
      if (!promptReady || awaitingAi || loading) return;
      handledFinalRef.current = true;
      acceptingRef.current = true;
      wantListenRef.current = false;
      setInterim("");
      setListening(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;

      const id = `u-${Date.now()}`;
      setBubbles((prev) => [
        ...prev,
        { id, role: "user", text: clean, translation: "" },
      ]);
      setSuggestions([]);

      void (async () => {
        const tr = await translateEnToTr(clean);
        if (tr) {
          setBubbles((prev) =>
            prev.map((b) => (b.id === id ? { ...b, translation: tr } : b)),
          );
        }
        acceptingRef.current = false;
        await continueAfterAnswer(clean);
      })();
    },
    [awaitingAi, continueAfterAnswer, loading, promptReady],
  );

  async function startListening() {
    if (awaitingAi || loading || !promptReady || acceptingRef.current) return;
    if (listening) {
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
    wantListenRef.current = true;

    const bindRecognition = (recognition: BrowserSpeechRecognition) => {
      recognition.lang = "en-US";
      recognition.interimResults = true;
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
        if (err === "no-speech" && wantListenRef.current && restartCountRef.current < 4) return;
        setListening(false);
        recognitionRef.current = null;
        wantListenRef.current = false;
        if (err === "not-allowed" || err === "service-not-allowed") {
          flash(t(language, "speakMicUnsupported"));
          return;
        }
        if (finalBufferRef.current.trim()) acceptAnswer(finalBufferRef.current);
        else flash(t(language, "speakTryAgain"));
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
    if (awaitingAi || loading || !promptReady) return;
    stopListening();
    acceptAnswer(text);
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

  const micEnabled = promptReady && !awaitingAi && !loading && !acceptingRef.current;
  const lastAssistantId = [...bubbles].reverse().find((b) => b.role === "assistant")?.id;

  return (
    <PracticeChatShell
      title="SPEAK"
      badge={
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
          <Mic size={15} />
        </span>
      }
      autoScrollKey={`${bubbles.length}-${interim}-${awaitingAi}-${promptReady}`}
      footerClassName="z-10 shrink-0 bg-transparent pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      footer={
        <div className="flex flex-col items-center gap-3 px-4 pb-4 pt-3">
          <p className="min-h-[1.25rem] max-w-[90%] text-center text-[13px] leading-5 text-[#9AA3AD]">
            {interim ||
              (listening ? t(language, "speakListening") : t(language, "speakTapMic"))}
          </p>
          <button
            type="button"
            aria-label={listening ? "Stop listening" : "Start listening"}
            aria-pressed={listening}
            disabled={!micEnabled && !listening}
            onClick={() => void startListening()}
            className={`speak-mic-btn flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#42A5F5] text-white shadow-[0_8px_24px_rgba(66,165,245,0.45)] transition active:scale-95 disabled:opacity-50 ${
              listening ? "speak-mic-listening" : ""
            }`}
          >
            <Mic size={32} strokeWidth={2.2} />
          </button>
        </div>
      }
    >
      {loading && !bubbles.length ? (
        <div className="flex items-start gap-2.5">
          <MammothAvatar size={44} />
          <div className="flex items-center gap-1.5 rounded-[18px] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
          </div>
        </div>
      ) : null}

      {bubbles.map((bubble) =>
        bubble.role === "assistant" ? (
          <div key={bubble.id} className="flex items-start gap-2.5">
            <MammothAvatar size={44} />
            <div className="min-w-0 max-w-[82%] overflow-hidden rounded-[18px] bg-white shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
              <div className="px-3.5 py-3">
                <RoleplayTypewriter
                  key={bubble.id}
                  text={bubble.text}
                  active={Boolean(bubble.typing)}
                  speed={2}
                  className="text-[16px] leading-6 text-[#333]"
                  onDone={() => {
                    setBubbles((prev) =>
                      prev.map((b) => (b.id === bubble.id ? { ...b, typing: false } : b)),
                    );
                    if (bubble.id === lastAssistantId) setPromptReady(true);
                  }}
                />
                {!bubble.typing ? (
                  <BubbleActions
                    text={bubble.text}
                    onToggleTranslate={() =>
                      setOpenTr((prev) => ({ ...prev, [bubble.id]: !prev[bubble.id] }))
                    }
                  />
                ) : null}
              </div>
              {openTr[bubble.id] && !bubble.typing && bubble.translation ? (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] leading-5 text-[#555]">
                  {bubble.translation}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div key={bubble.id} className="flex justify-end">
            <div className="max-w-[82%] overflow-hidden rounded-[18px] rounded-br-md bg-[#B3E5FC] shadow-sm">
              <div className="px-4 py-2.5">
                <p className="text-[15px] leading-6 text-[#333]">{bubble.text}</p>
                <BubbleActions
                  text={bubble.text}
                  tone="user"
                  onToggleTranslate={() =>
                    setOpenTr((prev) => ({ ...prev, [bubble.id]: !prev[bubble.id] }))
                  }
                />
              </div>
              {openTr[bubble.id] && bubble.translation ? (
                <div className="border-t border-[#90CAF9]/60 bg-[#E1F5FE] px-4 py-2.5 text-[13px] leading-5 text-[#37474F]">
                  {bubble.translation}
                </div>
              ) : null}
            </div>
          </div>
        ),
      )}

      {awaitingAi ? (
        <div className="flex items-start gap-2.5">
          <MammothAvatar size={44} />
          <div className="flex items-center gap-1.5 rounded-[18px] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(38,50,56,0.08)]">
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
            <span className="roleplay-typing-dot" />
          </div>
        </div>
      ) : null}

      {promptReady && !awaitingAi && suggestions.length > 0 ? (
        <div className="pt-2">
          <p className="mb-2 text-right text-[11px] font-semibold tracking-[0.06em] text-[#B0B8C1]">
            {t(language, "youCanSay")}
          </p>
          <div className="space-y-2.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.en}
                type="button"
                onClick={() => applySuggestion(suggestion.en)}
                className="w-full rounded-[16px] bg-white px-4 py-3.5 text-center shadow-[0_2px_10px_rgba(38,50,56,0.07)] transition active:scale-[0.99]"
              >
                <p className="text-[15px] font-medium leading-6 text-[#333]">{suggestion.en}</p>
                <p className="mt-1.5 text-[13px] leading-5 text-[#9AA3AD]">{suggestion.tr}</p>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </PracticeChatShell>
  );
}
