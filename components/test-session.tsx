"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, Languages, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";

export type { PracticeCard };

type ChatItem =
  | {
      id: string;
      kind: "question";
      prompt: string;
      speakText: string;
      translationBlank: string | null;
      translationFull: string | null;
      revealAnswer: boolean;
      showTranslation: boolean;
    }
  | { id: string; kind: "answer"; text: string }
  | {
      id: string;
      kind: "feedback";
      correct: boolean;
      correctAnswer: string;
      /** Turkish gloss of the correct answer word only — not the sentence. */
      answerTranslation: string | null;
      showTranslation: boolean;
    };

/** Intervening questions before a card can return (mirrors learn SRS boxes, session-scale). */
const RETURN_AFTER = [2, 3, 5, 8, 12, 18, 24];
/** Only allowed answer slot in prompts / TR translations. */
const BLANK = "____";

type CardSchedule = { box: number; dueStep: number };

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function answerPieces(answerEn: string, answerTr: string | null) {
  return [answerTr, answerEn]
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => value.trim())
    .sort((a, b) => b.length - a.length);
}

/**
 * Force the answer slot to plain ____ only.
 * Strips [], (), {}, BLANK tokens, and the EN/TR answer words — nothing else in that slot.
 */
function sanitizeBlankedTranslation(text: string, answerEn: string, answerTr: string | null) {
  let out = text;

  // Translator often turns placeholders into [], [ ], [BLANK], (BLANK), etc.
  out = out.replace(/\[\s*\]/g, BLANK);
  out = out.replace(/\(\s*\)/g, BLANK);
  out = out.replace(/\{\s*\}/g, BLANK);
  out = out.replace(/⟦\s*⟧/g, BLANK);
  out = out.replace(/«\s*»/g, BLANK);
  out = out.replace(/\[[^\]]*BLANK[^\]]*\]/gi, BLANK);
  out = out.replace(/\([^)]*BLANK[^)]*\)/gi, BLANK);
  out = out.replace(/⟦[^⟧]*BLANK[^⟧]*⟧/gi, BLANK);
  out = out.replace(/\bBLANK\b/gi, BLANK);
  // Any remaining square-bracket chunk is a leak — never keep [] in cloze TR.
  out = out.replace(/\[[^\]]*\]/g, BLANK);

  for (const piece of answerPieces(answerEn, answerTr)) {
    const esc = escapeRegExp(piece);
    out = out.replace(new RegExp(`[\\(\\{]\\s*${esc}\\s*[\\)\\}]`, "ig"), BLANK);
    out = out.replace(new RegExp(esc, "ig"), BLANK);
  }

  // ____ (gloss) / (gloss) ____ → ____
  out = out.replace(/_{2,}\s*[\(\{][^)\}]{0,48}[\)\}]/g, BLANK);
  out = out.replace(/[\(\{][^)\}]{0,48}[\)\}]\s*_{2,}/g, BLANK);

  // Normalize every blank run to exactly ____
  out = out.replace(/_{2,}/g, BLANK);
  out = out.replace(/(?:\s*____\s*)+/g, ` ${BLANK} `);

  return out
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?…])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\{\s*\}/g, "")
    .trim();
}

function blankExample(card: PracticeCard) {
  const example = card.example || `Please use the word "${card.target}" in this sentence.`;
  const blanked = sanitizeBlankedTranslation(example, card.target, card.translation);
  return blanked.includes(BLANK) ? blanked : `${BLANK} — ${example}`;
}

function fullExample(card: PracticeCard) {
  return card.example || `Please use the word "${card.target}" in this sentence.`;
}

async function translateText(text: string) {
  const clean = text.trim();
  if (!clean) return "";
  try {
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean.slice(0, 200), from: "en", to: "tr" }),
    });
    const data = (await response.json()) as { translation?: string; code?: string };
    const translation = String(data.translation || "").trim();
    // Never surface MyMemory quota spam as "translation".
    if (!translation || data.code === "QUOTA") return "";
    if (/MYMEMORY WARNING/i.test(translation)) return "";
    return translation;
  } catch {
    return "";
  }
}

/**
 * Translate cloze without sending a blank token (those become [] in MyMemory).
 * Split on ____, translate each side, rejoin with ____ only.
 */
async function translateKeepingBlanks(text: string, answerEn: string, answerTr: string | null) {
  const parts = text.split(/_{2,}/);
  if (parts.length <= 1) {
    const translated = await translateText(text);
    return translated ? sanitizeBlankedTranslation(translated, answerEn, answerTr) : "";
  }

  const translatedParts = await Promise.all(
    parts.map(async (part) => {
      const clean = part.trim();
      if (!clean) return "";
      return translateText(clean);
    }),
  );

  let out = "";
  for (let i = 0; i < translatedParts.length; i += 1) {
    if (i > 0) {
      out = out.replace(/\s+$/, "");
      out += out ? ` ${BLANK} ` : `${BLANK} `;
    }
    const piece = translatedParts[i];
    if (piece) out += piece;
  }

  return sanitizeBlankedTranslation(out.trim(), answerEn, answerTr);
}

async function resolveQuestionTranslations(card: PracticeCard, prompt: string) {
  const answerTr = (card.translation || "").trim() || null;
  const storedFull = (card.example_translation || "").trim();

  let full = storedFull;
  if (!full) {
    full = await translateText(fullExample(card));
  }

  let blank = await translateKeepingBlanks(prompt, card.target, answerTr);
  if (!blank && full) {
    blank = sanitizeBlankedTranslation(full, card.target, answerTr);
  }
  if (blank) {
    blank = sanitizeBlankedTranslation(blank, card.target, answerTr);
  }
  if (full && !blank) {
    blank = sanitizeBlankedTranslation(full, card.target, answerTr);
  }

  // Final hard guarantee: no brackets / answer words in the shown TR cloze.
  if (blank) blank = sanitizeBlankedTranslation(blank, card.target, answerTr);

  return {
    blank: blank || null,
    full: full || blank || null,
  };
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

function pickNextCard(
  pool: PracticeCard[],
  schedule: Record<string, CardSchedule>,
  step: number,
  excludeId: string | null,
  recentIds: string[],
) {
  if (!pool.length) return null;
  const lastId = recentIds[recentIds.length - 1] || null;
  const blocked = new Set([excludeId, lastId].filter(Boolean) as string[]);

  const ranked = [...pool].sort((a, b) => {
    const aDue = schedule[a.id]?.dueStep ?? 0;
    const bDue = schedule[b.id]?.dueStep ?? 0;
    const aBox = schedule[a.id]?.box ?? 0;
    const bBox = schedule[b.id]?.box ?? 0;
    if (aDue !== bDue) return aDue - bDue;
    return aBox - bBox;
  });

  const due = ranked.filter((card) => (schedule[card.id]?.dueStep ?? 0) <= step && !blocked.has(card.id));
  if (due.length) return due[0];

  const anyOther = ranked.find((card) => !blocked.has(card.id));
  return anyOther || ranked[0] || null;
}

/**
 * Active / unanswered: blanked TR (____).
 * After a correct answer: full sentence TR (blank filled).
 * Wrong answers stay blanked — don't spoil the gloss in the question bubble.
 */
function displayQuestionTranslation(item: {
  translationBlank: string | null;
  translationFull: string | null;
  revealAnswer: boolean;
}) {
  if (item.revealAnswer) {
    return item.translationFull || item.translationBlank || null;
  }
  return item.translationBlank || null;
}

export function TestSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const pool = useMemo(() => cards.filter((card) => card.target), [cards]);
  const [remaining, setRemaining] = useState(Math.min(10, Math.max(pool.length, 1)));
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [activeShowTranslation, setActiveShowTranslation] = useState(false);
  const [activeBlankTr, setActiveBlankTr] = useState<string | null>(null);
  const [activeFullTr, setActiveFullTr] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [locked, setLocked] = useState(false);
  const [step, setStep] = useState(0);
  const [schedule, setSchedule] = useState<Record<string, CardSchedule>>({});
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const started = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const translationCache = useRef<Record<string, { blank: string | null; full: string | null }>>({});

  useEffect(() => {
    if (started.current || !pool.length) return;
    started.current = true;
    const first = pickNextCard(pool, {}, 0, null, []);
    setCurrentId(first?.id || null);
  }, [pool]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.length, locked, activeShowTranslation]);

  const current = pool.find((card) => card.id === currentId) || null;
  const prompt = current ? blankExample(current) : "";
  const options = useMemo(
    () => (current ? buildOptions(pool, current) : []),
    [current, pool],
  );

  useEffect(() => {
    if (!current) {
      setActiveBlankTr(null);
      setActiveFullTr(null);
      setActiveShowTranslation(false);
      return;
    }
    setActiveShowTranslation(false);
    const cached = translationCache.current[current.id];
    if (cached) {
      setActiveBlankTr(cached.blank);
      setActiveFullTr(cached.full);
      return;
    }
    let cancelled = false;
    setTranslating(true);
    void resolveQuestionTranslations(current, blankExample(current)).then((result) => {
      if (cancelled) return;
      translationCache.current[current.id] = result;
      setActiveBlankTr(result.blank);
      setActiveFullTr(result.full);
      setTranslating(false);
    });
    return () => {
      cancelled = true;
    };
  }, [current?.id]);

  async function ensureTranslations(card: PracticeCard, blankPrompt: string) {
    const cached = translationCache.current[card.id];
    if (cached) return cached;
    const result = await resolveQuestionTranslations(card, blankPrompt);
    translationCache.current[card.id] = result;
    return result;
  }

  function toggleChatTranslation(id: string) {
    setChat((items) => items.map((item) => {
      if (item.id === id && (item.kind === "question" || item.kind === "feedback")) {
        return { ...item, showTranslation: !item.showTranslation };
      }
      return item;
    }));
  }

  async function toggleActiveTranslation() {
    if (!current) return;
    if (!activeBlankTr && !activeFullTr) {
      setTranslating(true);
      const result = await ensureTranslations(current, prompt);
      setActiveBlankTr(result.blank);
      setActiveFullTr(result.full);
      setTranslating(false);
    }
    setActiveShowTranslation((value) => !value);
  }

  function choose(answer: string) {
    if (!current || locked) return;
    setLocked(true);
    const correct = answer.toLocaleLowerCase() === current.target.toLocaleLowerCase();
    const qId = `q-${Date.now()}`;
    const aId = `a-${Date.now()}`;
    const fId = `f-${Date.now()}`;
    const answeredId = current.id;
    const answeredCard = current;
    const answeredPrompt = prompt;
    const prevBox = schedule[answeredId]?.box ?? 0;
    const nextBox = correct
      ? Math.min(prevBox + 1, RETURN_AFTER.length - 1)
      : 0;
    const gap = correct ? RETURN_AFTER[nextBox] : 2;
    const nextStep = step + 1;
    const nextSchedule: Record<string, CardSchedule> = {
      ...schedule,
      [answeredId]: { box: nextBox, dueStep: nextStep + gap },
    };
    const nextRecent = [...recentIds, answeredId].slice(-12);
    const cached = translationCache.current[answeredId];

    setChat((items) => [
      ...items,
      {
        id: qId,
        kind: "question",
        prompt: answeredPrompt,
        speakText: answeredPrompt,
        translationBlank: cached?.blank ?? activeBlankTr,
        translationFull: cached?.full ?? activeFullTr,
        revealAnswer: correct,
        showTranslation: activeShowTranslation,
      },
      { id: aId, kind: "answer", text: answer },
      {
        id: fId,
        kind: "feedback",
        correct,
        correctAnswer: answeredCard.target,
        answerTranslation: (answeredCard.translation || "").trim() || null,
        showTranslation: false,
      },
    ]);
    setRemaining((value) => Math.max(0, value - 1));
    setSchedule(nextSchedule);
    setRecentIds(nextRecent);
    setStep(nextStep);

    void fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cardId: answeredId,
        result: correct ? "correct" : "again",
        direction: "target_to_native",
      }),
    }).catch(() => undefined);

    if (!cached) {
      void ensureTranslations(answeredCard, answeredPrompt).then((result) => {
        setChat((items) =>
          items.map((item) => {
            if (item.id === qId && item.kind === "question") {
              return { ...item, translationBlank: result.blank, translationFull: result.full };
            }
            return item;
          }),
        );
      });
    }

    window.setTimeout(() => {
      const next = pickNextCard(pool, nextSchedule, nextStep, answeredId, nextRecent);
      setCurrentId(next?.id || null);
      setActiveShowTranslation(false);
      setLocked(false);
    }, 280);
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

  const done = remaining <= 0 && !locked;
  // Active question translate: blanked Turkish only (answer slot stays ___).
  const activeTranslationText = activeBlankTr;

  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-h-[calc(100dvh-5.5rem)] max-w-md flex-col">
      <header className="-mx-3 mb-2 flex shrink-0 items-center justify-between bg-white px-3 py-3 shadow-sm">
        <Link href="/practice" aria-label={t(language, "back")} className="text-[#555]"><ArrowLeft size={22} /></Link>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]">
            <CheckSquare size={15} />
          </span>
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">TEST</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]"><Settings size={20} strokeWidth={1.7} /></button>
      </header>

      {/* Touch-scroll only — hide the visible scrollbar gutter */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-4 pt-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {chat.map((item) => {
          if (item.kind === "question") {
            const shown = displayQuestionTranslation(item);
            return (
              <div key={item.id} className="flex items-start gap-2">
                <MammothAvatar />
                <div className="min-w-0 flex-1 overflow-hidden rounded-[16px] bg-white shadow-soft">
                  <div className="px-3.5 py-3">
                    <p className="prose-sentence text-[17px] leading-7 text-[#333]">{item.prompt}</p>
                    <div className="mt-2 flex gap-3 text-icon-blue">
                      <SpeakButton text={item.speakText} size={18} cloze />
                      <button type="button" aria-label="Translate" onClick={() => toggleChatTranslation(item.id)} className="transition active:scale-85">
                        <Languages size={18} />
                      </button>
                    </div>
                  </div>
                  {item.showTranslation && shown && (
                    <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[14px] text-[#555]">
                      <p className="prose-sentence">{shown}</p>
                    </div>
                  )}
                </div>
              </div>
            );
          }
          if (item.kind === "answer") {
            return (
              <div key={item.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-[16px] rounded-br-md bg-[#B3E5FC] px-4 py-2.5 text-[16px] text-[#333] shadow-sm">
                  {item.text}
                </div>
              </div>
            );
          }

          const feedbackLabel = item.correct ? t(language, "correct") : t(language, "wrong");
          const feedbackSpeak = item.correct
            ? feedbackLabel
            : `${feedbackLabel}. ${t(language, "correctIs")} ${item.correctAnswer}`;
          // Feedback translate = only the correct answer's Turkish gloss.
          const feedbackTr = item.answerTranslation;

          return (
            <div key={item.id} className="flex items-start gap-2">
              <MammothAvatar />
              <div className="min-w-0 flex-1 rounded-[16px] bg-white px-3.5 py-2.5 shadow-soft">
                <div className="flex items-center gap-2 text-[15px] font-medium text-[#333]">
                  <span className={`flex h-5 w-5 items-center justify-center rounded text-xs text-white ${item.correct ? "bg-[#4CAF50]" : "bg-red-500"}`}>
                    {item.correct ? "✓" : "✕"}
                  </span>
                  {feedbackLabel}
                </div>
                {!item.correct && (
                  <p className="mt-1.5 text-[14px] text-[#555]">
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
                  <p className="mt-2 text-[14px] text-[#555]">
                    {feedbackTr || (language === "tr" ? "Çeviri yok." : "No translation.")}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {!locked && !done && current && (
          <>
            <div className="flex items-start gap-2">
              <MammothAvatar />
              <div className="min-w-0 flex-1 overflow-hidden rounded-[16px] bg-white shadow-soft">
                <div className="px-3.5 py-3">
                  <p className="prose-sentence text-[17px] leading-7 text-[#333]">{prompt}</p>
                  <div className="mt-2 flex gap-3 text-icon-blue">
                    <SpeakButton text={prompt} size={18} cloze />
                    <button
                      type="button"
                      aria-label="Translate"
                      onClick={() => { void toggleActiveTranslation(); }}
                      className="transition active:scale-85"
                    >
                      <Languages size={18} />
                    </button>
                  </div>
                </div>
                {activeShowTranslation && (
                  <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[14px] text-[#555]">
                    <p className="prose-sentence">
                      {translating && !activeTranslationText
                        ? (language === "tr" ? "Çeviriliyor…" : "Translating…")
                        : (activeTranslationText || (language === "tr" ? "Çeviri bulunamadı." : "No translation."))}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex w-full flex-col items-end gap-2">
              <p className="w-full text-right text-[11px] font-semibold uppercase tracking-wide text-[#A0AEC0]">
                {t(language, "selectAnswer")}
                <span className="ml-2 font-normal normal-case tracking-normal text-muted">
                  · {t(language, "remaining")}: {remaining}
                </span>
              </p>
              {options.map((option, index) => (
                <button
                  key={`${option}-${index}`}
                  type="button"
                  onClick={() => { choose(option); }}
                  className="w-auto max-w-[88%] rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3.5 text-right text-[16px] leading-snug text-[#333] shadow-sm transition active:scale-[.98]"
                >
                  {option}
                </button>
              ))}
            </div>
          </>
        )}

        {done && (
          <div className="py-8 text-center">
            <p className="text-[17px] font-semibold text-[#333]">{t(language, "dailyDone")}</p>
            <Link href="/practice" className="duo-btn mt-4 inline-flex w-44">{t(language, "practice")}</Link>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>
    </div>
  );
}
