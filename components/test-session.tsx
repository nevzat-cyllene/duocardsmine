"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, Languages, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

export type PracticeCard = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  example_translation?: string | null;
};

type ChatItem =
  | { id: string; kind: "question"; prompt: string; speakText: string; translation: string | null; showTranslation: boolean }
  | { id: string; kind: "answer"; text: string }
  | { id: string; kind: "feedback"; correct: boolean; correctAnswer: string; showTranslation: boolean };

function blankExample(card: PracticeCard) {
  const example = card.example || `Please use the word "${card.target}" in this sentence.`;
  const escaped = card.target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blanked = example.replace(new RegExp(escaped, "ig"), "___");
  return blanked.includes("___") ? blanked : `___ — ${example}`;
}

/** TTS: fill blank with the real answer instead of saying "blank". */
function speakablePrompt(prompt: string, answer: string) {
  return prompt.replace(/___/g, answer);
}

function questionTranslation(card: PracticeCard) {
  return card.example_translation || card.translation || null;
}

function buildOptions(cards: PracticeCard[], current: PracticeCard) {
  const distractors = cards
    .filter((item) => item.id !== current.id)
    .map((item) => item.target)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  while (distractors.length < 2) distractors.push(["peer", "disposed to", "longer matter"][distractors.length] || "option");
  return [current.target, ...distractors].sort(() => Math.random() - 0.5);
}

export function TestSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const pool = useMemo(() => cards.filter((card) => card.target), [cards]);
  const [cursor, setCursor] = useState(0);
  const [remaining, setRemaining] = useState(Math.min(10, Math.max(pool.length, 1)));
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [activeShowTranslation, setActiveShowTranslation] = useState(false);
  const [locked, setLocked] = useState(false);

  const current = pool[cursor % Math.max(pool.length, 1)];
  const prompt = current ? blankExample(current) : "";
  const speakPrompt = current ? speakablePrompt(prompt, current.target) : "";
  const currentTranslation = current ? questionTranslation(current) : null;
  const options = useMemo(() => (current ? buildOptions(pool, current) : []), [current, pool, cursor]);

  function toggleChatTranslation(id: string) {
    setChat((items) => items.map((item) => {
      if (item.id === id && (item.kind === "question" || item.kind === "feedback")) {
        return { ...item, showTranslation: !item.showTranslation };
      }
      return item;
    }));
  }

  function choose(answer: string) {
    if (!current || locked) return;
    setLocked(true);
    const correct = answer.toLocaleLowerCase() === current.target.toLocaleLowerCase();
    const qId = `q-${Date.now()}`;
    const aId = `a-${Date.now()}`;
    const fId = `f-${Date.now()}`;
    setChat((items) => [
      ...items,
      {
        id: qId,
        kind: "question",
        prompt,
        speakText: speakablePrompt(prompt, current.target),
        translation: currentTranslation,
        showTranslation: activeShowTranslation,
      },
      { id: aId, kind: "answer", text: answer },
      { id: fId, kind: "feedback", correct, correctAnswer: current.target, showTranslation: false },
    ]);
    setRemaining((value) => Math.max(0, value - 1));
    window.setTimeout(() => {
      setCursor((value) => value + 1);
      setActiveShowTranslation(false);
      setLocked(false);
    }, 900);
  }

  if (!pool.length) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted"><ArrowLeft size={18} /> {t(language, "practice")}</Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">TEST</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "addWordsFirst")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">{t(language, "addWordCta")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col">
      <header className="-mx-3 mb-3 flex items-center justify-between bg-white px-3 py-3 shadow-sm">
        <Link href="/practice" aria-label={t(language, "back")} className="text-[#555]"><ArrowLeft size={22} /></Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
            <CheckSquare size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">TEST</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]"><Settings size={20} strokeWidth={1.7} /></button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto pb-4">
        {chat.map((item) => {
          if (item.kind === "question") {
            return (
              <div key={item.id} className="flex items-start gap-2">
                <MammothAvatar />
                <div className="max-w-[78%] overflow-hidden rounded-[16px] bg-white shadow-soft">
                  <div className="px-3.5 py-3">
                    <p className="text-[15px] leading-6 text-[#333]">{item.prompt}</p>
                    <div className="mt-2 flex gap-3 text-icon-blue">
                      <SpeakButton text={item.speakText} size={18} />
                      <button type="button" aria-label="Translate" onClick={() => toggleChatTranslation(item.id)} className="transition active:scale-85">
                        <Languages size={18} />
                      </button>
                    </div>
                  </div>
                  {item.showTranslation && item.translation && (
                    <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
                      {item.translation}
                    </div>
                  )}
                </div>
              </div>
            );
          }
          if (item.kind === "answer") {
            return (
              <div key={item.id} className="flex justify-end">
                <div className="max-w-[70%] rounded-[16px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[15px] text-[#333] shadow-sm">
                  {item.text}
                </div>
              </div>
            );
          }

          const feedbackLabel = item.correct ? t(language, "correct") : t(language, "wrong");
          const feedbackSpeak = item.correct
            ? feedbackLabel
            : `${feedbackLabel}. ${t(language, "correctIs")} ${item.correctAnswer}`;

          return (
            <div key={item.id} className="flex items-start gap-2">
              <MammothAvatar />
              <div className="rounded-[16px] bg-white px-3.5 py-2.5 shadow-soft">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[#333]">
                  <span className={`flex h-5 w-5 items-center justify-center rounded text-xs text-white ${item.correct ? "bg-[#4CAF50]" : "bg-red-500"}`}>
                    {item.correct ? "✓" : "✕"}
                  </span>
                  {feedbackLabel}
                </div>
                {!item.correct && (
                  <p className="mt-1.5 text-[13px] text-[#555]">
                    {t(language, "correctIs")} <span className="font-semibold text-[#333]">{item.correctAnswer}</span>
                  </p>
                )}
                <div className="mt-2 flex gap-3 text-icon-blue">
                  <SpeakButton text={feedbackSpeak} size={16} />
                  <button type="button" aria-label="Translate" onClick={() => toggleChatTranslation(item.id)} className="transition active:scale-85">
                    <Languages size={16} />
                  </button>
                </div>
                {item.showTranslation && (
                  <p className="mt-2 text-[13px] text-[#555]">
                    {item.correct
                      ? t(language === "tr" ? "en" : "tr", "correct")
                      : `${t(language === "tr" ? "en" : "tr", "wrong")}. ${t(language === "tr" ? "en" : "tr", "correctIs")} ${item.correctAnswer}`}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {!locked && current && (
          <div className="flex items-start gap-2">
            <MammothAvatar />
            <div className="max-w-[78%] overflow-hidden rounded-[16px] bg-white shadow-soft">
              <div className="px-3.5 py-3">
                <p className="text-[15px] leading-6 text-[#333]">{prompt}</p>
                <div className="mt-2 flex gap-3 text-icon-blue">
                  <SpeakButton text={speakPrompt} size={18} />
                  <button
                    type="button"
                    aria-label="Translate"
                    onClick={() => setActiveShowTranslation((value) => !value)}
                    className="transition active:scale-85"
                  >
                    <Languages size={18} />
                  </button>
                </div>
              </div>
              {activeShowTranslation && currentTranslation && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
                  {currentTranslation}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {!locked && (
        <div className="pb-2 pt-1">
          <p className="mb-2 text-center text-[12px] text-muted">
            {t(language, "remaining")}: {remaining} | <button type="button" className="underline">{t(language, "moreInfo")}</button>
          </p>
          <p className="mb-2 text-left text-[11px] font-semibold uppercase tracking-wide text-[#A0AEC0]">{t(language, "selectAnswer")}</p>
          {/* Answers flush left — same column as chat bubbles */}
          <div className="flex w-full flex-col items-start gap-2.5">
            {options.map((option, index) => (
              <button
                key={`${option}-${index}`}
                type="button"
                onClick={() => choose(option)}
                className="w-auto max-w-[88%] rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3 text-left text-[14px] text-[#333] shadow-sm transition active:scale-[.98]"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
