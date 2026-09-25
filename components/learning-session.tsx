"use client";

import Link from "next/link";
import { PointerEvent, SyntheticEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Check, ChevronLeft, Keyboard, Languages, MessageCircle, Mic, Pencil, Plus, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { WordDetailModal, type EnrichedPayload } from "@/components/word-detail-modal";
import { LearnOptionsModal } from "@/components/learn-options-modal";
import { useCardImage } from "@/components/use-card-image";
import { useLanguage } from "@/components/language-provider";
import { speakText, spokenText, prefetchSpeech } from "@/lib/speech";
import { highlightTarget } from "@/lib/highlight";
import { cardImageFallback } from "@/lib/card-image";
import {
  type CardFilter,
  type LearnOptions,
  accentToLang,
  readLearnOptions,
} from "@/lib/learn-options";
import { DAILY_FIRE_GOAL, type StreakStats } from "@/lib/streak";
import { updateLearnCacheQueue } from "@/lib/learn-cache";
import type { LearnCard } from "@/lib/learn-types";
import { t } from "@/lib/i18n";

type Card = LearnCard;

type UndoEntry = { card: Card; result: "correct" | "again" };

function asSynonyms(value: string[] | null | undefined) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function matchesFilter(card: Card, filter: CardFilter) {
  if (filter === "all") return true;
  const state = (card.progress?.state || "NEW").toUpperCase();
  if (filter === "new") return state === "NEW";
  if (filter === "learning") return state === "LEARNING";
  if (filter === "learned") return state === "LEARNED" || state === "KNOWN";
  return true;
}

function ExampleLine({ example, target, rate, lang }: { example: string; target: string; rate: number; lang: string }) {
  const parts = highlightTarget(example, spokenText(target));
  return (
    <div className="flex w-full justify-center px-4">
      <div className="flex max-w-full items-start gap-1.5">
        <SpeakButton
          text={example}
          size={16}
          className="mt-[3px] shrink-0 text-[#64B5F6]"
          label="Cümleyi dinle"
          rate={rate}
          lang={lang}
        />
        <p className="min-w-0 text-left text-[15px] leading-[1.55] text-[#4A4A4A]">
          {parts.map((part, index) => (
            <span key={`${part.text}-${index}`} className={part.highlight ? "font-bold text-[#E08A3C]" : undefined}>
              {part.text}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

function usePhonetic(word: string, stored: string | null, enabled: boolean) {
  const [ipa, setIpa] = useState("");
  useEffect(() => {
    if (!enabled) {
      setIpa("");
      return;
    }
    // Prefer live dictionary IPA; never keep AI-invented phonetics
    setIpa("");
    const clean = word.trim();
    if (clean.length < 2) return;
    let cancelled = false;
    void (async () => {
      const { fetchPhonetic } = await import("@/lib/phonetic");
      const text = await fetchPhonetic(clean);
      if (!cancelled) setIpa(text || "");
    })();
    return () => { cancelled = true; };
  }, [word, stored, enabled]);
  return ipa;
}

function CardFaceImage({ src, size }: { src: string; size: "front" | "back" }) {
  const box = size === "front" ? "h-[132px] w-[132px]" : "h-[124px] w-[124px]";
  return (
    <div className={`relative mx-auto shrink-0 overflow-hidden ${box}`}>
      <img
        src={src}
        alt=""
        className="h-full w-full object-contain"
        referrerPolicy="no-referrer"
        onError={(event) => {
          event.currentTarget.onerror = null;
          event.currentTarget.src = cardImageFallback();
        }}
      />
    </div>
  );
}

/** Speaker stays on the first line, same pattern as the example sentence. */
function CenteredWord({ text, rate, lang }: { text: string; rate: number; lang: string }) {
  return (
    <div className="flex w-full justify-center px-3">
      <div className="flex max-w-full items-start justify-center gap-1.5">
        <SpeakButton
          text={text}
          size={18}
          rate={rate}
          lang={lang}
          className="mt-0.5 shrink-0 text-[#64B5F6]"
        />
        <p className="min-w-0 text-left text-[22px] font-medium leading-snug text-[#333]">{text}</p>
      </div>
    </div>
  );
}

export function LearningSession({
  initialCards,
  initialStreak,
  onInteract,
}: {
  initialCards: Card[];
  initialStreak: StreakStats;
  onInteract?: () => void;
}) {
  const { language } = useLanguage();
  const [options, setOptions] = useState<LearnOptions>(defaultSafeOptions);
  const [allCards, setAllCards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<"left" | "right" | null>(null);
  const [message, setMessage] = useState("");
  const [showExampleTranslation, setShowExampleTranslation] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [todayFires, setTodayFires] = useState(initialStreak.todayFires);
  const [streakDays, setStreakDays] = useState(initialStreak.streakDays);
  const [dictByTarget, setDictByTarget] = useState<Record<string, EnrichedPayload>>({});
  const [exampleTranslation, setExampleTranslation] = useState("");
  const dragRef = useRef({
    x: 0,
    startX: 0,
    startT: 0,
    lastT: 0,
    samples: [] as Array<{ t: number; x: number }>,
  });
  const fetchedDict = useRef(new Set<string>());
  const spokenFor = useRef<string | null>(null);
  const hydratedQueue = useRef(false);

  useEffect(() => {
    setOptions(readLearnOptions());
    function sync(event: Event) {
      const detail = (event as CustomEvent<LearnOptions>).detail;
      if (detail) setOptions(detail);
      else setOptions(readLearnOptions());
    }
    window.addEventListener("wordnest-learn-options", sync);
    return () => window.removeEventListener("wordnest-learn-options", sync);
  }, []);

  useEffect(() => {
    setAllCards(initialCards);
    setIndex(0);
    setFlipped(false);
  }, [initialCards]);

  // Keep the client cache in sync so coming back to /learn shows the true remaining queue.
  useEffect(() => {
    if (!hydratedQueue.current) {
      hydratedQueue.current = true;
      return;
    }
    updateLearnCacheQueue(allCards);
  }, [allCards]);

  useEffect(() => {
    setTodayFires(initialStreak.todayFires);
    setStreakDays(initialStreak.streakDays);
  }, [initialStreak]);

  function bumpFire() {
    setTodayFires((current) => {
      const next = current + 1;
      // First time today hitting the goal → streak becomes at least 1 / +1 if continuing
      if (current < DAILY_FIRE_GOAL && next >= DAILY_FIRE_GOAL) {
        setStreakDays((days) => Math.max(1, days + (initialStreak.todayGoalMet ? 0 : 1)));
      }
      return next;
    });
  }

  function dropFire() {
    setTodayFires((current) => Math.max(0, current - 1));
  }

  const cards = useMemo(
    () => allCards.filter((card) => matchesFilter(card, options.filter)),
    [allCards, options.filter],
  );

  const card = cards[index];
  const rate = options.slowAudio ? 0.65 : 0.92;
  const speakLang = accentToLang(options.accent);
  const phonetic = usePhonetic(card?.target || "", card?.phonetic || null, options.showPronunciation);
  const imageScene = card ? (dictByTarget[card.target]?.imageScene || "") : "";
  const image = useCardImage(
    card?.target || "",
    card?.image_url,
    imageScene || undefined,
    card ? (dictByTarget[card.target]?.definition || card.definition) : undefined,
  );

  // Warm Edge TTS for this + next cards so flip is instant (Andrew neural, not robot bridge).
  useEffect(() => {
    if (!allCards.length) return;
    const upcoming = allCards.slice(index, index + 4);
    for (const next of upcoming) {
      prefetchSpeech(next.target, { lang: speakLang });
      if (next.example) prefetchSpeech(next.example, { lang: speakLang });
    }
  }, [allCards, index, speakLang]);

  useEffect(() => {
    setShowExampleTranslation(false);
    setExampleTranslation(card?.example_translation || "");
  }, [card?.id, card?.example_translation]);

  // DuoCards behaviour: the word is read aloud the moment the card is flipped — once per card.
  useEffect(() => {
    if (!flipped || !card) return;
    if (spokenFor.current === card.id) return;
    spokenFor.current = card.id;
    speakText(card.target, { rate, lang: speakLang });
  }, [flipped, card, rate, speakLang]);

  // WordUp-style: enrich gives imageScene (meaning-locked). Prefetch next cards too.
  useEffect(() => {
    const targets = allCards
      .slice(index, index + 3)
      .map((c) => c.target)
      .filter((t) => t && !fetchedDict.current.has(t));
    if (!targets.length) return;
    let cancelled = false;
    for (const target of targets) {
      fetchedDict.current.add(target);
      void (async () => {
        try {
          const response = await fetch("/api/ai/card-enrich", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ target }),
          });
          const data = await response.json();
          if (cancelled) return;
          if (response.ok) {
            setDictByTarget((current) => ({ ...current, [target]: data }));
          } else {
            fetchedDict.current.delete(target);
          }
        } catch {
          if (!cancelled) fetchedDict.current.delete(target);
        }
      })();
    }
    return () => { cancelled = true; };
  }, [allCards, index]);

  async function toggleExampleTranslation() {
    if (!card) return;
    if (showExampleTranslation) {
      setShowExampleTranslation(false);
      return;
    }
    setShowExampleTranslation(true);
    if (exampleTranslation || !card.example) return;
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: card.example, from: "en", to: "tr" }),
      });
      const data = await response.json();
      if (data.translation) setExampleTranslation(data.translation);
    } catch {
      /* leave the line empty */
    }
  }

  const detailWord = useMemo(() => {
    if (!card) return null;
    const usage = (card.usage_note || "").split("\n").map((line) => line.trim()).filter(Boolean)[0] || null;
    return {
      target: card.target,
      definition: card.definition,
      translation: card.translation,
      usageNote: usage,
      synonyms: asSynonyms(card.synonyms),
      examples: [card.example].filter(Boolean) as string[],
    };
  }, [card]);

  function speak(value = card?.target) {
    speakText(value || "", { rate, lang: speakLang });
  }

  const handleFilterChange = useCallback((filter: CardFilter) => {
    setOptions((current) => ({ ...current, filter }));
    setIndex(0);
    setFlipped(false);
  }, []);

  async function undo() {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    onInteract?.();
    setUndoStack((stack) => stack.slice(0, -1));
    setAllCards((items) => {
      if (items.some((item) => item.id === last.card.id)) return items;
      return [last.card, ...items];
    });
    setIndex(0);
    setFlipped(false);
    setDragX(0);
    dropFire();
    try {
      await fetch(`/api/cards/${last.card.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
    } catch {
      /* local undo still applied */
    }
  }

  async function review(result: "correct" | "again") {
    if (!card || exiting) return;
    onInteract?.();
    setMessage("");
    const reviewed = card;
    const reviewedId = card.id;
    setExiting(result === "correct" ? "right" : "left");
    setDragX(result === "correct" ? window.innerWidth + 80 : -(window.innerWidth + 80));

    // Fire-and-forget: the next card never waits for the network.
    void fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: reviewedId, result, direction: "target_to_native" }),
    })
      .then((response) => {
        if (!response.ok) throw new Error();
      })
      .catch(() => setMessage(t(language, "progressSaveFail")));

    await new Promise((resolve) => window.setTimeout(resolve, 160));
    setUndoStack((stack) => [...stack.slice(-19), { card: reviewed, result }]);
    setAllCards((items) => items.filter((item) => item.id !== reviewedId));
    bumpFire();
    setIndex(0);
    setFlipped(false);
    setDragX(0);
    setExiting(null);
    setDetailOpen(false);
    setShowExampleTranslation(false);
  }

  function recentVelocity() {
    const samples = dragRef.current.samples;
    if (samples.length < 2) return 0;
    const latest = samples[samples.length - 1];
    const windowMs = 80;
    let earliest = samples[0];
    for (let i = samples.length - 2; i >= 0; i -= 1) {
      if (latest.t - samples[i].t > windowMs) break;
      earliest = samples[i];
    }
    const dt = Math.max(16, latest.t - earliest.t);
    return (latest.x - earliest.x) / dt;
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (exiting) return;
    // Don't capture swipe when tapping speaker / icons — otherwise click never fires and the card flips.
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, .speak-btn")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const now = performance.now();
    dragRef.current = {
      x: 0,
      startX: event.clientX,
      startT: now,
      lastT: now,
      samples: [{ t: now, x: 0 }],
    };
    setDragging(true);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging || exiting) return;
    const x = event.clientX - dragRef.current.startX;
    const now = performance.now();
    dragRef.current.x = x;
    dragRef.current.lastT = now;
    dragRef.current.samples.push({ t: now, x });
    if (dragRef.current.samples.length > 12) dragRef.current.samples.shift();
    setDragX(x);
  }

  function pointerUp() {
    if (!dragging) return;
    setDragging(false);
    const dx = dragRef.current.x;
    const velocity = recentVelocity();
    const flick = Math.abs(velocity) > 0.32 && Math.abs(dx) > 16;
    if (dx > 55 || (flick && velocity > 0)) void review("correct");
    else if (dx < -55 || (flick && velocity < 0)) void review("again");
    else setDragX(0);
  }

  if (!card) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/10 text-accent"><Check size={38} /></div>
        <h1 className="mt-6 text-2xl font-bold">{t(language, "dailyDone")}</h1>
        <p className="mt-2 max-w-xs text-muted">{t(language, "dailyDoneHint")}</p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => setOptionsOpen(true)} className="rounded-full border border-border bg-white px-5 py-2.5 text-sm font-medium text-[#555]">
            <Settings size={18} className="mr-2 inline" />{language === "tr" ? "Seçenekler" : "Options"}
          </button>
          <Link href="/" className="duo-btn !mt-0 w-40">{t(language, "home")}</Link>
        </div>
        <LearnOptionsModal
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          canUndo={undoStack.length > 0}
          onUndo={() => void undo()}
          onFilterChange={handleFilterChange}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-1.5rem)] max-h-[calc(100dvh-1.5rem)] max-w-[420px] flex-col overflow-hidden bg-[#F5F7FA] -mx-3 px-3 sm:-mx-4 sm:px-4">
      <header className="flex items-center justify-between px-1 pb-1 pt-2">
        <Link href="/" aria-label={t(language, "back")} className="flex h-10 w-10 items-center justify-start text-[#333]">
          <ChevronLeft size={30} strokeWidth={1.6} />
        </Link>
        <div
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[15px] font-bold ${
            streakDays > 0 ? "bg-[#FFE0B2] text-[#E65100]" : "bg-[#ECEFF1] text-[#90A4AE]"
          }`}
          title={language === "tr" ? "Günlük streak" : "Daily streak"}
        >
          <span aria-hidden>{streakDays > 0 ? "🔥" : "🧊"}</span>
          <span>{streakDays}</span>
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden px-2 pt-4 [perspective:1400px]">
        {/* DuoCards: lightly fanned deck — only top corners peek; sides stay inside overflow */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-3 top-3 bottom-0 z-0 rounded-[18px] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-[#D7DDE5]"
          style={{ transform: "rotate(-2.8deg)", transformOrigin: "center bottom" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-3 top-2 bottom-0 z-0 rounded-[18px] bg-white shadow-[0_2px_6px_rgba(0,0,0,0.07)] ring-1 ring-[#CDD5DF]"
          style={{ transform: "rotate(2.4deg)", transformOrigin: "center bottom" }}
        />

        <div
          key={card.id}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onClick={(event) => {
            if ((event.target as HTMLElement | null)?.closest("button, a, .speak-btn, input, textarea")) return;
            if (Math.abs(dragX) < 8 && !exiting) {
              onInteract?.();
              setFlipped((value) => !value);
            }
          }}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX / 28}deg)`,
            opacity: exiting ? 0 : 1,
            transition: dragging ? "none" : "transform 160ms cubic-bezier(.2,.9,.3,1), opacity 160ms cubic-bezier(.2,.9,.3,1)",
          }}
          className="relative z-10 h-full cursor-grab select-none touch-none active:cursor-grabbing"
        >
          <div
            className="relative h-full w-full [transform-style:preserve-3d]"
            style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", transition: "transform 360ms cubic-bezier(.2,.75,.25,1)" }}
          >
            {/* Front: top-anchored, no flex centering — avoids the high→low jump when image/phonetic settle */}
            <div
              className={`absolute inset-0 flex flex-col items-center rounded-[18px] border border-[#E8ECF0] bg-white px-6 pb-8 pt-12 text-center shadow-[0_2px_12px_rgba(0,0,0,0.08)] [backface-visibility:hidden] ${flipped ? "pointer-events-none" : ""}`}
            >
              {options.showImages ? (
                <div className="shrink-0">
                  <CardFaceImage src={image} size="front" />
                </div>
              ) : (
                <div className="h-8 shrink-0" aria-hidden />
              )}
              <div className="mt-10 flex w-full shrink-0 flex-col items-center">
                <CenteredWord text={card.target} rate={rate} lang={speakLang} />
                <p className="mt-2 min-h-[18px] w-full text-center font-mono text-[13px] tracking-wide text-[#9AA3AD]">
                  {options.showPronunciation && phonetic ? phonetic : "\u00A0"}
                </p>
              </div>
              <div className="min-h-0 flex-1" aria-hidden />
            </div>

            <div
              className={`absolute inset-0 flex flex-col rounded-[18px] border border-[#E8ECF0] bg-white px-5 pb-5 pt-8 text-center shadow-[0_2px_12px_rgba(0,0,0,0.08)] [backface-visibility:hidden] ${flipped ? "" : "pointer-events-none"}`}
              style={{ transform: "rotateY(180deg)" }}
            >
              <div className="mt-2 flex min-h-0 flex-1 flex-col">
                {options.showImages ? (
                  <div className="mx-auto shrink-0">
                    <CardFaceImage src={image} size="back" />
                  </div>
                ) : null}

                <p className={`w-full shrink-0 text-center text-[14px] leading-5 text-[#9B9B9B] ${options.showImages ? "mt-2.5" : "mt-6"}`}>
                  {card.translation || "—"}
                </p>

                <div className="mt-1 w-full shrink-0">
                  <CenteredWord text={card.target} rate={rate} lang={speakLang} />
                </div>
                <p className="mt-0.5 min-h-[16px] w-full shrink-0 text-center font-mono text-[12px] tracking-wide text-[#9AA3AD]">
                  {options.showPronunciation && phonetic ? phonetic : "\u00A0"}
                </p>

                <div className="mx-auto my-2 h-px w-full max-w-[280px] shrink-0 bg-[#E8ECF0]" />

                <div className="min-h-0 shrink overflow-y-auto">
                  {card.example && <ExampleLine example={card.example} target={card.target} rate={rate} lang={speakLang} />}
                  {showExampleTranslation && exampleTranslation && (
                    <p className="mt-1.5 px-3 text-center text-[14px] leading-5 text-[#8A8A8A]">{exampleTranslation}</p>
                  )}
                </div>

                <CardIcons
                  cardId={card.id}
                  onDefinition={() => setDetailOpen(true)}
                  onTranslation={() => { void toggleExampleTranslation(); }}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          className="pointer-events-none absolute -left-1 top-24 z-20 rounded-xl bg-red-500 px-3 py-2 text-xs font-bold text-white"
          style={{ opacity: dragX < -20 ? Math.min(1, Math.abs(dragX) / 70) : 0 }}
        >
          {t(language, "studyAgain")}
        </div>
        <div
          className="pointer-events-none absolute -right-1 top-24 z-20 rounded-xl bg-green-500 px-3 py-2 text-xs font-bold text-white"
          style={{ opacity: dragX > 20 ? Math.min(1, dragX / 70) : 0 }}
        >
          {t(language, "gotIt")}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between px-2 pb-2 pt-2">
        <button
          type="button"
          aria-label={language === "tr" ? "Seçenekler" : "Options"}
          onClick={() => setOptionsOpen(true)}
          className="flex h-10 w-10 items-center justify-center text-[#9AA3AD]"
        >
          <Settings size={24} strokeWidth={1.55} />
        </button>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="Yazma modu"
            onClick={() => setFlipped(true)}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#9AA3AD] shadow-sm"
          >
            <Keyboard size={22} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label="Dinle"
            onClick={() => speak()}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#9AA3AD] shadow-sm"
          >
            <Mic size={22} strokeWidth={1.55} />
          </button>
        </div>
        <Link
          href="/cards/new"
          aria-label={t(language, "addWord")}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#555] shadow-sm"
        >
          <Plus size={26} strokeWidth={1.7} />
        </Link>
      </div>

      {message && <p role="alert" className="pb-2 text-center text-sm text-red-600">{message}</p>}
      <WordDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        word={detailWord}
        prefetched={card ? dictByTarget[card.target] : null}
      />
      <LearnOptionsModal
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        canUndo={undoStack.length > 0}
        onUndo={() => void undo()}
        onFilterChange={handleFilterChange}
      />
    </div>
  );
}

function defaultSafeOptions(): LearnOptions {
  return {
    sound: true,
    accent: "US",
    showPronunciation: true,
    showImages: true,
    slowAudio: false,
    filter: "all",
  };
}

function CardIcons({ cardId, onDefinition, onTranslation }: { cardId: string; onDefinition: () => void; onTranslation: () => void }) {
  function stop(event: SyntheticEvent) {
    event.stopPropagation();
  }
  return (
    <div
      className="relative z-20 mt-4 flex shrink-0 items-center justify-center gap-6 pt-1 text-[#64B5F6]"
      onPointerDown={stop}
      onClick={stop}
    >
      <button type="button" aria-label="Sözlük" onPointerDown={stop} onClick={(event) => { stop(event); onDefinition(); }} className="flex h-11 w-11 items-center justify-center transition active:scale-85">
        <BookOpen size={23} strokeWidth={1.65} />
      </button>
      <button type="button" aria-label="Çeviri" onPointerDown={stop} onClick={(event) => { stop(event); onTranslation(); }} className="flex h-11 w-11 items-center justify-center transition active:scale-85">
        <Languages size={23} strokeWidth={1.65} />
      </button>
      <Link href={`/cards/${cardId}`} aria-label="Yorum" onPointerDown={stop} onClick={stop} className="flex h-11 w-11 items-center justify-center transition active:scale-85">
        <MessageCircle size={23} strokeWidth={1.65} />
      </Link>
      <Link href={`/cards/${cardId}/edit`} aria-label="Düzenle" onPointerDown={stop} onClick={stop} className="flex h-11 w-11 items-center justify-center transition active:scale-85">
        <Pencil size={23} strokeWidth={1.65} />
      </Link>
    </div>
  );
}
