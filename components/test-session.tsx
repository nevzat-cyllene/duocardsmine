"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, Languages, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { isResetPriority, pickPracticeSet, practiceUrgency, softShuffle } from "@/lib/practice-priority";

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

function uniquePieces(...values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const clean = String(value || "").trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase("tr-TR");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.sort((a, b) => b.length - a.length);
}

function answerPieces(answerEn: string, answerTr: string | null, ...extraGlosses: string[]) {
  return uniquePieces(answerTr, answerEn, ...extraGlosses);
}

function normalizeClozeSpacing(text: string) {
  return text
    .replace(/_{2,}/g, BLANK)
    .replace(/(?:\s*____\s*)+/g, ` ${BLANK} `)
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?…])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\{\s*\}/g, "")
    .trim();
}

/**
 * Replace every answer gloss / EN leak with ____ (including Turkish suffixes).
 * Unanswered translations MUST keep a blank — never leak the filled sentence.
 */
function sanitizeBlankedTranslation(
  text: string,
  answerEn: string,
  answerTr: string | null,
  extraGlosses: string[] = [],
) {
  let out = text;

  out = out.replace(/\[\s*\]/g, BLANK);
  out = out.replace(/\(\s*\)/g, BLANK);
  out = out.replace(/\{\s*\}/g, BLANK);
  out = out.replace(/⟦\s*⟧/g, BLANK);
  out = out.replace(/«\s*»/g, BLANK);
  out = out.replace(/\[[^\]]*BLANK[^\]]*\]/gi, BLANK);
  out = out.replace(/\([^)]*BLANK[^)]*\)/gi, BLANK);
  out = out.replace(/⟦[^⟧]*BLANK[^⟧]*⟧/gi, BLANK);
  out = out.replace(/\bBLANK\b/gi, BLANK);
  out = out.replace(/\[[^\]]*\]/g, BLANK);

  for (const piece of answerPieces(answerEn, answerTr, ...extraGlosses)) {
    const esc = escapeRegExp(piece);
    out = out.replace(new RegExp(`[\\(\\{]\\s*${esc}\\s*[\\)\\}]`, "ig"), BLANK);
    // özellik / özelliği / özelliklerinden / traits → ____
    out = out.replace(new RegExp(`${esc}[a-zA-ZçğıöşüÇĞİÖŞÜ]*`, "ig"), BLANK);
  }

  out = out.replace(/_{2,}\s*[\(\{][^)\}]{0,48}[\)\}]/g, BLANK);
  out = out.replace(/[\(\{][^)\}]{0,48}[\)\}]\s*_{2,}/g, BLANK);

  return normalizeClozeSpacing(out);
}

/** Last-resort hide: blank any token that starts with the gloss/answer stem. */
function forceBlankAnswer(text: string, answerEn: string, answerTr: string | null, extraGlosses: string[] = []) {
  let out = sanitizeBlankedTranslation(text, answerEn, answerTr, extraGlosses);
  if (out.includes(BLANK)) return out;

  const stems = answerPieces(answerEn, answerTr, ...extraGlosses)
    .map((piece) => piece.slice(0, Math.min(piece.length, Math.max(3, piece.length - 1))))
    .filter((stem) => stem.length >= 3);

  for (const stem of stems) {
    const esc = escapeRegExp(stem);
    out = out.replace(new RegExp(`${esc}[a-zA-ZçğıöşüÇĞİÖŞÜ]*`, "ig"), BLANK);
  }
  return normalizeClozeSpacing(out);
}

function markAnswerInEnglish(example: string, answerEn: string, sentinel: string) {
  const forms = uniquePieces(
    answerEn,
    answerEn.endsWith("s") ? answerEn.slice(0, -1) : `${answerEn}s`,
    answerEn.endsWith("y") ? `${answerEn.slice(0, -1)}ies` : "",
  ).sort((a, b) => b.length - a.length);

  const marked = example;
  for (const form of forms) {
    const next = marked.replace(new RegExp(`\\b${escapeRegExp(form)}\\b`, "i"), sentinel);
    if (next !== marked) return next;
  }
  return marked;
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

const TRANSLATION_CACHE_VER = "blank-v3";

/**
 * 1) Translate the complete English sentence (filled answer).
 * 2) For unanswered UI: hide the answer's Turkish with ____.
 * Never split-translate around ____ (that made nonsense fragments).
 */
async function resolveQuestionTranslations(card: PracticeCard, _prompt: string) {
  const answerEn = (card.target || "").trim();
  const answerTr = (card.translation || "").trim() || null;
  const storedFull = (card.example_translation || "").trim();

  let full = storedFull;
  if (!full) {
    full = await translateText(fullExample(card));
  }

  // Extra gloss from translating the EN answer alone — catches synonym forms in the sentence TR.
  const liveGloss = answerEn ? await translateText(answerEn) : "";
  const extraGlosses = uniquePieces(liveGloss).filter(
    (g) => g.toLocaleLowerCase("tr-TR") !== (answerTr || "").toLocaleLowerCase("tr-TR"),
  );

  let blank = full ? forceBlankAnswer(full, answerEn, answerTr, extraGlosses) : "";

  // If gloss wasn't found in the sentence TR, re-translate with a sentinel in the EN blank slot.
  if (full && !blank.includes(BLANK)) {
    const SENTINEL = "XQBLANKX";
    const markedEn = markAnswerInEnglish(fullExample(card), answerEn, SENTINEL);
    if (markedEn.includes(SENTINEL)) {
      const markedTr = await translateText(markedEn);
      if (markedTr) {
        blank = normalizeClozeSpacing(
          markedTr
            .replace(new RegExp(escapeRegExp(SENTINEL), "gi"), BLANK)
            .replace(/XQ\s*BLANK\s*X/gi, BLANK),
        );
        blank = forceBlankAnswer(blank, answerEn, answerTr, extraGlosses);
      }
    }
  }

  // Unanswered UI must never receive a filled sentence.
  if (full && blank && !blank.includes(BLANK)) {
    blank = forceBlankAnswer(full, answerEn, answerTr, extraGlosses);
  }
  if (blank && !blank.includes(BLANK)) {
    blank = "";
  }

  return {
    blank: blank || null,
    full: full || null,
  };
}

function buildOptions(cards: PracticeCard[], current: PracticeCard) {
  const distractors = softShuffle(cards.filter((item) => item.id !== current.id))
    .map((item) => item.target)
    .slice(0, 2);
  while (distractors.length < 2) distractors.push(["peer", "disposed to", "longer matter"][distractors.length] || "option");
  return softShuffle([current.target, ...distractors]);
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
  const recent = new Set(recentIds.slice(-6));

  const candidates = pool.filter((card) => !blocked.has(card.id));
  if (!candidates.length) return pool[0] || null;

  // Session-due first, but among them prefer reset / left-swiped / urgent cards.
  const sessionDue = candidates.filter((card) => (schedule[card.id]?.dueStep ?? 0) <= step);
  const pool_ = sessionDue.length ? sessionDue : candidates;

  const ranked = [...pool_].sort((a, b) => {
    const aReset = isResetPriority(a) ? 1 : 0;
    const bReset = isResetPriority(b) ? 1 : 0;
    if (bReset !== aReset) return bReset - aReset;

    const aDue = schedule[a.id]?.dueStep ?? 0;
    const bDue = schedule[b.id]?.dueStep ?? 0;
    if (aDue !== bDue) return aDue - bDue;

    const aRecent = recent.has(a.id) ? 1 : 0;
    const bRecent = recent.has(b.id) ? 1 : 0;
    if (aRecent !== bRecent) return aRecent - bRecent;

    return practiceUrgency(b) - practiceUrgency(a);
  });

  // Soft pick among the top few so tests aren't identical every run.
  const top = ranked.slice(0, Math.min(4, ranked.length));
  return softShuffle(top)[0] || ranked[0] || null;
}

/**
 * answered (revealAnswer=true, correct): full sentence TR.
 * unanswered / wrong: blanked TR only — never leak the filled gloss.
 */
function displayQuestionTranslation(item: {
  translationBlank: string | null;
  translationFull: string | null;
  revealAnswer: boolean;
}) {
  if (item.revealAnswer) {
    return item.translationFull || item.translationBlank || null;
  }
  const blank = item.translationBlank;
  if (!blank) return null;
  // Unanswered: only show text that still hides the answer.
  return blank.includes(BLANK) ? blank : null;
}

export function TestSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  // Prefer reset / recent study words; soft band so each session varies.
  const pool = useMemo(
    () => pickPracticeSet(cards, Math.min(24, Math.max(cards.length, 1)), { bandMultiplier: 2.5 }),
    [cards],
  );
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

  function cacheKey(cardId: string) {
    return `${TRANSLATION_CACHE_VER}:${cardId}`;
  }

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
    const cached = translationCache.current[cacheKey(current.id)];
    if (cached) {
      setActiveBlankTr(cached.blank);
      setActiveFullTr(cached.full);
      return;
    }
    let cancelled = false;
    setTranslating(true);
    void resolveQuestionTranslations(current, blankExample(current)).then((result) => {
      if (cancelled) return;
      translationCache.current[cacheKey(current.id)] = result;
      setActiveBlankTr(result.blank);
      setActiveFullTr(result.full);
      setTranslating(false);
    });
    return () => {
      cancelled = true;
    };
  }, [current?.id]);

  async function ensureTranslations(card: PracticeCard, blankPrompt: string) {
    const key = cacheKey(card.id);
    const cached = translationCache.current[key];
    if (cached) return cached;
    const result = await resolveQuestionTranslations(card, blankPrompt);
    translationCache.current[key] = result;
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
    const cached = translationCache.current[cacheKey(answeredId)];

    setChat((items) => [
      ...items,
      {
        id: qId,
        kind: "question",
        prompt: answeredPrompt,
        speakText: answeredPrompt,
        translationBlank: cached?.blank ?? activeBlankTr,
        translationFull: cached?.full ?? activeFullTr,
        // answered + correct → full TR; unanswered path never uses revealAnswer
        revealAnswer: correct,
        showTranslation: activeShowTranslation,
      },
      { id: aId, kind: "answer", text: answer },
      {
        id: fId,
        kind: "feedback",
        correct,
        correctAnswer: answeredCard.target,
        showTranslation: false,
      },
    ]);
    setRemaining((value) => Math.max(0, value - 1));
    setSchedule(nextSchedule);
    setRecentIds(nextRecent);
    setStep(nextStep);

    void (async () => {
      const body = {
        cardId: answeredId,
        reviewId: crypto.randomUUID(),
        result: correct ? "correct" : "again",
        direction: "target_to_native",
      };
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const response = await fetch("/api/reviews", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(body),
          });
          if (response.ok) return;
          if (response.status < 500 && response.status !== 401) return;
        } catch {
          /* retry once */
        }
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    })();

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
  // Active question = unanswered → only blanked TR (must contain ____).
  const activeTranslationText = (() => {
    if (!activeBlankTr) return null;
    if (activeBlankTr.includes(BLANK)) return activeBlankTr;
    if (!current) return null;
    const forced = forceBlankAnswer(activeBlankTr, current.target, current.translation);
    return forced.includes(BLANK) ? forced : null;
  })();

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
          // Translate the feedback line itself (not the card word from the question).
          // Secondary line: opposite of Turkish UI → EN; otherwise TR (readable bilingual cue).
          const otherLang = language === "tr" ? "en" : "tr";
          const feedbackLineTr = item.correct
            ? t(otherLang, "correct")
            : `${t(otherLang, "wrong")}. ${t(otherLang, "correctIs")} ${item.correctAnswer}`;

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
                  <SpeakButton text={feedbackSpeak} size={18} />
                  <button type="button" aria-label="Translate" onClick={() => toggleChatTranslation(item.id)} className="transition active:scale-85">
                    <Languages size={16} />
                  </button>
                </div>
                {item.showTranslation && (
                  <p className="mt-2 text-[14px] text-[#555]">
                    {feedbackLineTr}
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
                        ? t(language, "translating")
                        : (activeTranslationText || t(language, "noTranslation"))}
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
