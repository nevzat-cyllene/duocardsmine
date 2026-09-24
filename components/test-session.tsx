"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, Languages, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";

type Card = { id: string; target: string; translation: string | null; example: string | null };

type ChatItem =
  | { kind: "question"; prompt: string; translation?: string | null; showTranslation: boolean }
  | { kind: "answer"; text: string }
  | { kind: "feedback"; correct: boolean };

function blankExample(card: Card) {
  const example = card.example || `I need to use "${card.target}" carefully.`;
  const escaped = card.target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blanked = example.replace(new RegExp(escaped, "ig"), "___");
  return blanked.includes("___") ? blanked : `${example.replace(/\.$/, "")} ___`;
}

function buildOptions(cards: Card[], current: Card) {
  const distractors = cards
    .filter((item) => item.id !== current.id)
    .map((item) => item.target)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  while (distractors.length < 2) distractors.push(distractors[0] || "longer matter");
  return [current.target, ...distractors].sort(() => Math.random() - 0.5);
}

function MammothAvatar() {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FFE0B2]">
      <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden>
        <ellipse cx="20" cy="24" rx="14" ry="12" fill="#FF8A50" />
        <circle cx="20" cy="16" r="10" fill="#FF9A60" />
        <ellipse cx="8" cy="18" rx="4" ry="7" fill="#FF8A50" />
        <ellipse cx="32" cy="18" rx="4" ry="7" fill="#FF8A50" />
        <circle cx="16" cy="15" r="1.8" fill="#333" />
        <circle cx="24" cy="15" r="1.8" fill="#333" />
        <path d="M18 20 Q20 22 22 20" stroke="#333" strokeWidth="1.2" fill="none" />
        <rect x="14" y="8" width="12" height="4" rx="1" fill="#333" />
        <path d="M12 28 Q10 34 14 36" stroke="#EEE" strokeWidth="2.5" fill="none" />
        <path d="M28 28 Q30 34 26 36" stroke="#EEE" strokeWidth="2.5" fill="none" />
      </svg>
    </div>
  );
}

export function TestSession({ cards }: { cards: Card[] }) {
  const pool = useMemo(() => cards.filter((card) => card.target), [cards]);
  const [cursor, setCursor] = useState(0);
  const [remaining, setRemaining] = useState(Math.min(10, Math.max(pool.length, 1)));
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [showTranslation, setShowTranslation] = useState(false);
  const [locked, setLocked] = useState(false);

  const current = pool[cursor % Math.max(pool.length, 1)];
  const prompt = current ? blankExample(current) : "";
  const options = useMemo(() => (current ? buildOptions(pool, current) : []), [current, pool, cursor]);

  function choose(answer: string) {
    if (!current || locked) return;
    setLocked(true);
    const correct = answer.toLocaleLowerCase() === current.target.toLocaleLowerCase();
    setChat((items) => [
      ...items,
      { kind: "question", prompt, translation: current.translation, showTranslation },
      { kind: "answer", text: answer },
      { kind: "feedback", correct },
    ]);
    setRemaining((value) => Math.max(0, value - 1));
    window.setTimeout(() => {
      setCursor((value) => value + 1);
      setShowTranslation(false);
      setLocked(false);
    }, 700);
  }

  if (!pool.length) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted"><ArrowLeft size={18} /> Practice</Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">TEST</h1>
          <p className="mt-3 text-sm text-muted">Bu modu kişiselleştirmek için önce birkaç kelime ekle.</p>
          <Link href="/cards/new" className="duo-btn mt-6">Kelime ekle</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col">
      <header className="-mx-3 mb-3 flex items-center justify-between bg-white px-3 py-3 shadow-sm">
        <Link href="/practice" aria-label="Geri" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
            <CheckSquare size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">TEST</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]"><Settings size={20} strokeWidth={1.7} /></button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto pb-4">
        {chat.map((item, index) => {
          if (item.kind === "question") {
            return (
              <div key={`q-${index}`} className="flex items-start gap-2">
                <MammothAvatar />
                <div className="max-w-[78%] overflow-hidden rounded-[16px] bg-white shadow-soft">
                  <div className="px-3.5 py-3">
                    <p className="text-[15px] leading-6 text-[#333]">{item.prompt}</p>
                    <div className="mt-2 flex gap-3 text-icon-blue">
                      <SpeakButton text={item.prompt.replace(/___/g, "blank")} size={18} />
                      <Languages size={18} className="opacity-70" />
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
              <div key={`a-${index}`} className="flex justify-end">
                <div className="max-w-[70%] rounded-[16px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[15px] text-[#333] shadow-sm">
                  {item.text}
                </div>
              </div>
            );
          }
          return (
            <div key={`f-${index}`} className="flex items-start gap-2">
              <MammothAvatar />
              <div className="rounded-[16px] bg-white px-3.5 py-2.5 shadow-soft">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[#333]">
                  <span className={`flex h-5 w-5 items-center justify-center rounded ${item.correct ? "bg-[#4CAF50] text-white" : "bg-red-500 text-white"} text-xs`}>
                    {item.correct ? "✓" : "✕"}
                  </span>
                  {item.correct ? "correct answer" : "wrong answer"}
                </div>
                <div className="mt-2 flex gap-3 text-icon-blue">
                  <SpeakButton text={item.correct ? "correct answer" : "wrong answer"} size={16} />
                  <Languages size={16} className="opacity-70" />
                </div>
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
                  <SpeakButton text={prompt.replace(/___/g, "blank")} size={18} />
                  <button type="button" aria-label="Translate" onClick={() => setShowTranslation((value) => !value)} className="transition active:scale-85">
                    <Languages size={18} />
                  </button>
                </div>
              </div>
              {showTranslation && current.translation && (
                <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
                  {current.translation}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="pb-2 pt-1">
        <p className="mb-2 text-center text-[12px] text-muted">
          Remaining messages: {remaining} | <button type="button" className="underline">more info</button>
        </p>
        <p className="mb-2 text-right text-[11px] font-semibold uppercase tracking-wide text-[#A0AEC0]">Select answer</p>
        <div className="space-y-2.5">
          {options.map((option, index) => (
            <div key={`${option}-${index}`} className={`flex ${index % 2 === 0 ? "justify-end" : "justify-start"}`}>
              <button
                type="button"
                disabled={locked}
                onClick={() => choose(option)}
                className="max-w-[88%] rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3 text-left text-[14px] text-[#333] shadow-sm transition active:scale-[.98] disabled:opacity-60"
              >
                {option}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
