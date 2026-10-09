"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Headphones, Languages, Mic } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { RoleplayTypewriter } from "@/components/roleplay-typewriter";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet, softShuffle } from "@/lib/practice-priority";
import { speakText, unlockSpeech } from "@/lib/speech";

type ListenSuggestion = { en: string; tr: string };
type ListenRound = {
  prompt: string;
  promptTr: string;
  suggestions: ListenSuggestion[];
};

type ListenBubble = {
  id: string;
  role: "assistant" | "user";
  text: string;
  translation: string;
  typing?: boolean;
};

function fallbackRound(focus: PracticeCard[], pool: PracticeCard[]): ListenRound {
  const primary = focus[0] || pool[0];
  const secondary = focus[1] || pool.find((c) => c.id !== primary?.id) || primary;
  const target = primary?.target?.trim() || "this";
  const prompt =
    primary?.example?.trim() ||
    `Listen carefully: people often use "${target}" in everyday talk. What does it mean to you?`;
  const promptTr =
    primary?.example_translation?.trim() ||
    `Dikkatle dinle: insanlar günlük konuşmada sıkça "${target}" kullanır. Senin için ne ifade ediyor?`;
  const s1En = `I think ${target} means ${primary?.translation || "something useful"}.`;
  const s1Tr = primary?.translation
    ? `${target} bence "${primary.translation}" demek.`
    : s1En;
  const s2Target = secondary?.target?.trim() || target;
  const s2En =
    secondary?.example?.trim() || `I also hear ${s2Target} in simple conversations.`;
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

export function ListenSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const { flash } = useSaveToast();
  const queue = useMemo(
    () => pickPracticeSet(cards, Math.min(20, cards.length), { bandMultiplier: 2.4 }),
    [cards],
  );

  const [bubbles, setBubbles] = useState<ListenBubble[]>([]);
  const [suggestions, setSuggestions] = useState<ListenSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [awaitingAi, setAwaitingAi] = useState(false);
  const [promptReady, setPromptReady] = useState(false);
  const [openTr, setOpenTr] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const excludePromptRef = useRef("");
  const handledFinalRef = useRef(false);
  const wantListenRef = useRef(false);
  const finalBufferRef = useRef("");
  const restartCountRef = useRef(0);
  const bubblesRef = useRef<ListenBubble[]>([]);
  const acceptingRef = useRef(false);
  const usedFocusIdsRef = useRef<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  bubblesRef.current = bubbles;

  const stopMic = useCallback(() => {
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
        const res = await fetch("/api/ai/listen", {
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
        if (!res.ok) throw new Error("listen api failed");
        const data = (await res.json()) as ListenRound & { prompt_tr?: string };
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
        } satisfies ListenRound;
      } catch {
        return fallbackRound(focus, seed);
      }
    },
    [language, queue],
  );

  const appendAssistant = useCallback((round: ListenRound) => {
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
    setInput("");
    usedFocusIdsRef.current = new Set();
    stopMic();
    const round = await fetchRound();
    setLoading(false);
    if (round) appendAssistant(round);
  }, [appendAssistant, fetchRound, stopMic]);

  useEffect(() => {
    void startConversation();
    return () => stopMic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      setListening(false);
      setInput("");
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;

      const id = `u-${Date.now()}`;
      setBubbles((prev) => [...prev, { id, role: "user", text: clean, translation: "" }]);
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

  function submitTyped(event?: FormEvent) {
    event?.preventDefault();
    if (!input.trim()) return;
    stopMic();
    acceptAnswer(input);
  }

  async function startMic() {
    if (awaitingAi || loading || !promptReady || acceptingRef.current) return;

    if (listening) {
      const buffered = finalBufferRef.current.trim() || input.trim();
      stopMic();
      if (buffered) acceptAnswer(buffered);
      return;
    }

    // If there is typed text, mic acts as send (ASK-style).
    if (input.trim()) {
      acceptAnswer(input);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      flash(t(language, "speakMicUnsupported"));
      inputRef.current?.focus();
      return;
    }

    const allowed = await ensureMicPermission();
    if (!allowed) {
      flash(t(language, "speakMicUnsupported"));
      return;
    }

    unlockSpeech();
    handledFinalRef.current = false;
    finalBufferRef.current = "";
    restartCountRef.current = 0;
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
        setInput(live);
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
    stopMic();
    acceptAnswer(text);
  }

  if (!queue.length) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted">
          <ArrowLeft size={18} /> {t(language, "practice")}
        </Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">LISTEN</h1>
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
      title="LISTEN"
      badge={
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
          <Headphones size={15} />
        </span>
      }
      autoScrollKey={`${bubbles.length}-${input}-${awaitingAi}-${promptReady}`}
      footerClassName="z-10 shrink-0 border-t border-[#E8EEF5] bg-[#EEF2F6] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      footer={
        <form onSubmit={submitTyped} className="flex items-center gap-2 px-3 py-2.5">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t(language, "typeOrSpeak")}
            disabled={!micEnabled && !listening}
            className="h-12 flex-1 rounded-full border-0 bg-white px-4 text-[15px] text-[#333] shadow-[0_1px_4px_rgba(38,50,56,0.06)] outline-none placeholder:text-[#B0B8C1] disabled:opacity-60"
          />
          <button
            type="button"
            aria-label={listening ? "Stop listening" : "Speak"}
            aria-pressed={listening}
            disabled={!micEnabled && !listening}
            onClick={() => void startMic()}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#42A5F5] text-white shadow-[0_6px_18px_rgba(66,165,245,0.4)] transition active:scale-95 disabled:opacity-50 ${
              listening ? "speak-mic-listening" : ""
            }`}
          >
            <Mic size={22} strokeWidth={2.2} />
          </button>
        </form>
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
                    if (bubble.id === lastAssistantId) {
                      setPromptReady(true);
                      unlockSpeech();
                      speakText(bubble.text, { force: true });
                    }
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
            {t(language, "youCanReply")}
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
