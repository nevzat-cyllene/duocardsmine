"use client";

import Image from "next/image";
import Link from "next/link";
import { PointerEvent, useEffect, useMemo, useState } from "react";
import { BookOpen, Check, ChevronLeft, Flame, Keyboard, Languages, MessageCircle, Mic, Pencil, Plus, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { WordDetailModal } from "@/components/word-detail-modal";
import { useLanguage } from "@/components/language-provider";
import { speakText } from "@/lib/speech";
import { highlightTarget } from "@/lib/highlight";
import { cardImageFallback, cardImageUrl } from "@/lib/card-image";
import { t } from "@/lib/i18n";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  phonetic: string | null;
  image_url: string | null;
  synonyms: string[] | null;
  usage_note: string | null;
  progress: { state: string; review_box: number; due_at: string | null } | null;
};

function asSynonyms(value: string[] | null | undefined) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function ExampleLine({ example, target, rate }: { example: string; target: string; rate: number }) {
  const parts = highlightTarget(example, target);
  return (
    <div className="flex items-start gap-2.5 text-left text-[15px] leading-6 text-[#444]">
      <SpeakButton text={example} size={20} className="mt-0.5 text-[#75b2e7]" label="Cümleyi dinle" rate={rate} />
      <p>
        {parts.map((part, index) => (
          <span key={`${part.text}-${index}`} className={part.highlight ? "font-bold text-[#FF6600]" : undefined}>
            {part.text}
          </span>
        ))}
      </p>
    </div>
  );
}

function usePhonetic(word: string, stored: string | null) {
  const [ipa, setIpa] = useState(stored || "");
  useEffect(() => {
    setIpa(stored || "");
    if (stored) return;
    const clean = word.trim();
    if (clean.length < 2) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = clean.split(/\s+/)[0];
        const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(token)}`);
        if (!response.ok) return;
        const data = await response.json() as Array<{ phonetic?: string; phonetics?: Array<{ text?: string }> }>;
        const entry = data?.[0];
        const text = entry?.phonetic || entry?.phonetics?.find((item) => item.text)?.text || "";
        if (!cancelled && text) setIpa(text);
      } catch {
        /* optional */
      }
    })();
    return () => { cancelled = true; };
  }, [word, stored]);
  return ipa;
}

export function LearningSession({ initialCards }: { initialCards: Card[] }) {
  const { language } = useLanguage();
  const [cards, setCards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<"left" | "right" | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [showExampleTranslation, setShowExampleTranslation] = useState(false);
  const [slowAudio, setSlowAudio] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const card = cards[index];
  const nextCard = cards[index + 1] || null;
  const rate = slowAudio ? 0.65 : 0.92;
  const phonetic = usePhonetic(card?.target || "", card?.phonetic || null);

  const detailWord = useMemo(() => {
    if (!card) return null;
    const usage = (card.usage_note || "").split("\n").map((line) => line.trim()).filter(Boolean)[0] || null;
    return {
      target: card.target,
      definition: card.definition,
      usageNote: usage,
      synonyms: asSynonyms(card.synonyms),
      examples: [card.example].filter(Boolean) as string[],
    };
  }, [card]);

  function speak(value = card?.target) {
    speakText(value || "", { rate, lang: "en-US" });
  }

  async function review(result: "correct" | "again") {
    if (!card || saving || exiting) return;
    setSaving(true);
    setMessage("");
    const reviewedId = card.id;
    const direction = result === "correct" ? "right" : "left";
    setExiting(direction);
    setDragX(result === "correct" ? window.innerWidth + 420 : -(window.innerWidth + 420));

    const responsePromise = fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: reviewedId, result, direction: "target_to_native" }),
    });

    // Advance to next card as soon as exit animation finishes — no white gap
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    const nextCards = cards.filter((item) => item.id !== reviewedId);
    setCards(nextCards);
    setIndex(0);
    setFlipped(false);
    setDragX(0);
    setExiting(null);
    setDetailOpen(false);
    setShowExampleTranslation(false);

    try {
      const response = await responsePromise;
      if (!response.ok) throw new Error();
    } catch {
      setMessage(t(language, "progressSaveFail"));
    } finally {
      setSaving(false);
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (exiting) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging && !exiting) setDragX((value) => value + event.movementX);
  }

  function pointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (dragX > 90) void review("correct");
    else if (dragX < -90) void review("again");
    else setDragX(0);
  }

  if (!card) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/10 text-accent"><Check size={38} /></div>
        <h1 className="mt-6 text-2xl font-bold">{t(language, "dailyDone")}</h1>
        <p className="mt-2 max-w-xs text-muted">{t(language, "dailyDoneHint")}</p>
        <Link href="/" className="duo-btn mt-8 w-56">{t(language, "home")}</Link>
      </div>
    );
  }

  const image = card.image_url || cardImageUrl(card.target);
  const nextImage = nextCard ? (nextCard.image_url || cardImageUrl(nextCard.target)) : null;

  return (
    <div className="mx-auto max-w-md space-y-2">
      <header className="flex items-center justify-between px-1 pt-1">
        <Link href="/" aria-label={t(language, "back")} className="text-[#333]"><ChevronLeft size={28} strokeWidth={1.8} /></Link>
        <div className="flex items-center gap-1 rounded-full bg-[#FFF3E0] px-2.5 py-1 text-[#FF6600]">
          <Flame size={22} fill="currentColor" />
          <span className="text-[15px] font-bold">26</span>
        </div>
      </header>

      <div className="relative px-1 pt-3 [perspective:1400px]">
        {/* Next card peek — prevents white flash after swipe */}
        {nextCard && nextImage && (
          <div className="pointer-events-none absolute inset-x-2 top-4 z-0 min-h-[560px] scale-[0.97] rounded-[20px] border border-border/40 bg-white px-5 pb-8 pt-6 opacity-90 shadow-sm">
            <div className="relative mx-auto h-36 w-full max-w-[200px] overflow-hidden rounded-[16px] bg-[#F0F7FA]">
              <Image src={nextImage} alt="" fill sizes="200px" className="object-cover" />
            </div>
            <p className="mt-8 text-center text-[26px] font-medium text-[#333]">{nextCard.target}</p>
          </div>
        )}

        <div
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onClick={() => { if (Math.abs(dragX) < 10 && !exiting) setFlipped((value) => !value); }}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)`,
            transition: dragging ? "none" : "transform .22s ease-out",
            zIndex: 10,
          }}
          className="relative min-h-[560px] cursor-grab select-none touch-pan-y active:cursor-grabbing"
        >
          <div
            className="relative min-h-[560px] w-full [transform-style:preserve-3d]"
            style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", transition: "transform 520ms cubic-bezier(.2,.75,.25,1)" }}
          >
            {/* FRONT: compact image + word + IPA (Anki-style recognition: don't give away meaning with huge picture) */}
            <div className="absolute inset-0 flex flex-col items-center rounded-[20px] border border-border/50 bg-white px-5 pb-8 pt-8 text-center shadow-card [backface-visibility:hidden]">
              <div className="relative mx-auto h-36 w-full max-w-[200px] overflow-hidden rounded-[16px] bg-[#F0F7FA]">
                <Image
                  src={image}
                  alt=""
                  fill
                  priority
                  sizes="200px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = cardImageFallback(card.target); }}
                />
              </div>
              <div className="mt-10 flex flex-1 flex-col items-center justify-start">
                <div className="inline-flex items-center justify-center gap-2.5 text-[28px] font-medium text-[#333]">
                  <SpeakButton text={card.target} size={26} rate={rate} className="text-[#75b2e7]" />
                  <span>{card.target}</span>
                </div>
                {phonetic ? (
                  <p className="mt-2 font-mono text-[15px] tracking-wide text-[#888]">{phonetic}</p>
                ) : null}
              </div>
            </div>

            {/* BACK: larger image + translation + word + IPA + example */}
            <div
              className="absolute inset-0 flex flex-col rounded-[20px] border border-border/50 bg-white px-5 pb-16 pt-5 text-center shadow-card [backface-visibility:hidden]"
              style={{ transform: "rotateY(180deg)" }}
            >
              <div className="relative mx-auto h-52 w-full max-w-[280px] overflow-hidden rounded-[18px] bg-[#F0F7FA]">
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes="280px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = cardImageFallback(card.target); }}
                />
              </div>
              <div className="mt-4 flex flex-1 flex-col">
                <p className="text-[14px] text-[#888]">{card.translation || "—"}</p>
                <div className="mt-1 inline-flex items-center justify-center gap-2 text-[26px] font-medium text-[#333]">
                  <SpeakButton text={card.target} size={24} rate={rate} className="text-[#75b2e7]" />
                  <span>{card.target}</span>
                </div>
                {phonetic ? (
                  <p className="mt-1 font-mono text-[14px] tracking-wide text-[#888]">{phonetic}</p>
                ) : null}
                <div className="my-4 h-px bg-[#E8ECF0]" />
                {card.example && <ExampleLine example={card.example} target={card.target} rate={rate} />}
                {showExampleTranslation && card.example_translation && (
                  <p className="mt-3 text-left text-sm text-[#888]">{card.example_translation}</p>
                )}
              </div>
              <CardIcons
                cardId={card.id}
                onDefinition={() => setDetailOpen(true)}
                onTranslation={() => setShowExampleTranslation((value) => !value)}
              />
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute -left-1 top-20 z-20 rounded-xl bg-red-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX < -35 ? Math.min(1, Math.abs(dragX) / 100) : 0 }}>
          {t(language, "studyAgain")}
        </div>
        <div className="pointer-events-none absolute -right-1 top-20 z-20 rounded-xl bg-green-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX > 35 ? Math.min(1, dragX / 100) : 0 }}>
          {t(language, "gotIt")}
        </div>
      </div>

      <div className="flex items-center justify-between px-4 pt-3">
        <button type="button" aria-label="Ses ayarları" title="Yavaş ses" onClick={() => setSlowAudio((value) => !value)} className={`text-[#9AA3AD] ${slowAudio ? "text-accent" : ""}`}>
          <Settings size={24} strokeWidth={1.6} />
        </button>
        <div className="flex items-center gap-5 text-[#9AA3AD]">
          <button type="button" aria-label="Yazma modu" onClick={() => setFlipped(true)}><Keyboard size={24} strokeWidth={1.6} /></button>
          <button type="button" aria-label="Dinle" onClick={() => speak()}><Mic size={24} strokeWidth={1.6} /></button>
        </div>
        <Link href="/cards/new" aria-label={t(language, "addWord")} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#555] shadow-soft">
          <Plus size={26} strokeWidth={1.8} />
        </Link>
      </div>

      {message && <p role="alert" className="text-center text-sm text-red-600">{message}</p>}
      <WordDetailModal open={detailOpen} onClose={() => setDetailOpen(false)} word={detailWord} />
    </div>
  );
}

function CardIcons({ cardId, onDefinition, onTranslation }: { cardId: string; onDefinition: () => void; onTranslation: () => void }) {
  return (
    <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-9 text-[#75b2e7]">
      <button type="button" aria-label="Sözlük" onClick={(event) => { event.stopPropagation(); onDefinition(); }} className="transition active:scale-85">
        <BookOpen size={24} strokeWidth={1.7} />
      </button>
      <button type="button" aria-label="Çeviri" onClick={(event) => { event.stopPropagation(); onTranslation(); }} className="transition active:scale-85">
        <Languages size={24} strokeWidth={1.7} />
      </button>
      <Link href={`/cards/${cardId}`} aria-label="Yorum" onClick={(event) => event.stopPropagation()} className="transition active:scale-85">
        <MessageCircle size={24} strokeWidth={1.7} />
      </Link>
      <Link href={`/cards/${cardId}/edit`} aria-label="Düzenle" onClick={(event) => event.stopPropagation()} className="transition active:scale-85">
        <Pencil size={24} strokeWidth={1.7} />
      </Link>
    </div>
  );
}
