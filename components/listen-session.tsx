"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Headphones, Languages, Mic } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { RoleplayTypewriter } from "@/components/roleplay-typewriter";
import { SpeakButton } from "@/components/speak-button";
import { VoiceRecordBar } from "@/components/voice-record-bar";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet } from "@/lib/practice-priority";
import { prefetchSpeech, speakText, unlockSpeech } from "@/lib/speech";
import { voiceRecordSupported } from "@/lib/voice-record";
import {
  cardPayload,
  createFocusUsage,
  markFocusUsed,
  naturalFocusFallback,
  pickPrimaryFocus,
} from "@/lib/vocab-focus";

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
  // User bubble is light cyan — default --icon-blue washes out; use CSS !important class.
  const icon =
    tone === "user" ? "speak-btn-on-cyan text-[#1565C0]" : "text-[#64B5F6]";
  return (
    <div
      className={`mt-2.5 flex items-center gap-3 ${tone === "user" ? "text-[#1565C0]" : "text-[#64B5F6]"}`}
    >
      <SpeakButton text={text} size={18} className={icon} />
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
  const { language, nativeLanguage } = useLanguage();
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
  const [recording, setRecording] = useState(false);

  const excludePromptRef = useRef("");
  const handledFinalRef = useRef(false);
  const bubblesRef = useRef<ListenBubble[]>([]);
  const acceptingRef = useRef(false);
  const focusUsageRef = useRef(createFocusUsage());
  const inputRef = useRef<HTMLInputElement>(null);
  bubblesRef.current = bubbles;

  const fetchRound = useCallback(
    async (opts?: { lastAnswer?: string; excludePrompt?: string }) => {
      const seed = queue.slice(0, 12);
      if (!seed.length) return null;

      const primary = pickPrimaryFocus(seed, focusUsageRef.current);
      if (primary) markFocusUsed(focusUsageRef.current, primary.id);

      const history = bubblesRef.current.slice(-10).map((b) => ({
        role: b.role === "assistant" ? "assistant" : "user",
        content: b.text,
      }));

      try {
        const res = await fetch("/api/ai/listen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nativeLanguage,
            excludePrompt: opts?.excludePrompt || excludePromptRef.current || "",
            lastAnswer: opts?.lastAnswer || "",
            history,
            primaryFocus: primary ? cardPayload(primary) : null,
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
        return naturalFocusFallback(primary, seed, {
          lastAnswer: opts?.lastAnswer,
          mode: "listen",
        });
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
    void prefetchSpeech(round.prompt, { lang: "en-US" });
  }, []);

  const startConversation = useCallback(async () => {
    setLoading(true);
    setBubbles([]);
    setSuggestions([]);
    setPromptReady(false);
    setInput("");
    setRecording(false);
    focusUsageRef.current = createFocusUsage();
    const round = await fetchRound();
    setLoading(false);
    if (round) appendAssistant(round);
  }, [appendAssistant, fetchRound]);

  useEffect(() => {
    void startConversation();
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
      setRecording(false);
      setInput("");

      const id = `u-${Date.now()}`;
      setBubbles((prev) => [...prev, { id, role: "user", text: clean, translation: "" }]);
      setSuggestions([]);
      void prefetchSpeech(clean, { lang: "en-US" });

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
    if (!input.trim() || recording) return;
    acceptAnswer(input);
  }

  function openRecorder() {
    if (awaitingAi || loading || !promptReady || acceptingRef.current || recording) return;
    if (input.trim()) {
      acceptAnswer(input);
      return;
    }
    if (!voiceRecordSupported()) {
      flash(t(language, "speakMicUnsupported"));
      inputRef.current?.focus();
      return;
    }
    unlockSpeech();
    handledFinalRef.current = false;
    setRecording(true);
  }

  function applySuggestion(text: string) {
    if (awaitingAi || loading || !promptReady || recording) return;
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

  const micEnabled =
    promptReady && !awaitingAi && !loading && !acceptingRef.current && !recording;
  const lastAssistantId = [...bubbles].reverse().find((b) => b.role === "assistant")?.id;

  return (
    <>
      <PracticeChatShell
        title="LISTEN"
        badge={
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
            <Headphones size={15} />
          </span>
        }
        autoScrollKey={`${bubbles.length}-${input}-${awaitingAi}-${promptReady}-${recording}`}
        footerClassName="z-10 shrink-0 border-t border-[#E8EEF5] bg-[#EEF2F6] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        footer={
          <form onSubmit={submitTyped} className="flex items-center gap-2 px-3 py-2.5">
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={recording ? t(language, "voiceRecording") : t(language, "typeOrSpeak")}
              disabled={!micEnabled}
              className="h-12 flex-1 rounded-full border-0 bg-white px-4 text-[15px] text-[#333] shadow-[0_1px_4px_rgba(38,50,56,0.06)] outline-none placeholder:text-[#B0B8C1] disabled:opacity-60"
            />
            <button
              type="button"
              aria-label="Start recording"
              disabled={!micEnabled}
              onClick={openRecorder}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#42A5F5] text-white shadow-[0_6px_18px_rgba(66,165,245,0.4)] transition active:scale-95 disabled:opacity-50"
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
      <VoiceRecordBar
        open={recording}
        language={language}
        sttLanguage="en"
        onCancel={() => setRecording(false)}
        onTranscript={(text) => {
          setRecording(false);
          acceptAnswer(text);
        }}
        onError={(message) => flash(message)}
      />
    </>
  );
}
