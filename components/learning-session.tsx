"use client";

import Image from "next/image";
import Link from "next/link";
import { PointerEvent, useMemo, useState } from "react";
import { BookOpen, Check, ChevronLeft, Flame, Keyboard, Languages, MessageCircle, Mic, Pencil, Plus, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { WordDetailModal } from "@/components/word-detail-modal";
import { speakText } from "@/lib/speech";
import { highlightTarget } from "@/lib/highlight";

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

function imageFor(target: string) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target}, simple language learning flashcard visual, no text`)}`;
}

function fallbackImageFor(target: string) {
  return `https://loremflickr.com/800/600/${encodeURIComponent(target)}`;
}

function asSynonyms(value: string[] | null | undefined) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function ExampleLine({ example, target, rate }: { example: string; target: string; rate: number }) {
  const parts = highlightTarget(example, target);
  return (
    <div className="flex items-start gap-2 text-left text-[15px] leading-6 text-[#444]">
      <SpeakButton text={example} size={20} className="mt-0.5" label="Cümleyi dinle" rate={rate} />
      <p>
        {parts.map((part, index) => (
          <span key={`${part.text}-${index}`} className={part.highlight ? "target-highlight" : undefined}>
            {part.text}
          </span>
        ))}
      </p>
    </div>
  );
}

export function LearningSession({ initialCards }: { initialCards: Card[] }) {
  const [cards, setCards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [showExampleTranslation, setShowExampleTranslation] = useState(false);
  const [slowAudio, setSlowAudio] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const card = cards[index];
  const rate = slowAudio ? 0.65 : 1;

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
    speakText(value || "", { rate });
  }

  async function review(result: "correct" | "again") {
    if (!card || saving) return;
    setSaving(true);
    setMessage("");
    const reviewedId = card.id;
    const reviewedIndex = index;
    setDragX(result === "correct" ? window.innerWidth + 500 : -(window.innerWidth + 500));
    const responsePromise = fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: reviewedId, result, direction: "target_to_native" }),
    });
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    try {
      const response = await responsePromise;
      if (!response.ok) throw new Error();
      const nextCards = cards.filter((item) => item.id !== reviewedId);
      setCards(nextCards);
      setIndex(Math.min(reviewedIndex, Math.max(0, nextCards.length - 1)));
      setFlipped(false);
      setDragX(0);
      setDetailOpen(false);
      setShowExampleTranslation(false);
    } catch {
      setDragX(0);
      setMessage("İlerleme kaydedilemedi. Tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging) setDragX((value) => value + event.movementX);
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
        <h1 className="mt-6 text-2xl font-bold">Günlük tamam!</h1>
        <p className="mt-2 max-w-xs text-muted">Yeni kartların veya zamanı gelen tekrarların olduğunda burada görünecek.</p>
        <Link href="/" className="duo-btn mt-8 w-56">Ana sayfa</Link>
      </div>
    );
  }

  const image = card.image_url || imageFor(card.target);

  return (
    <div className="mx-auto max-w-md space-y-2">
      <header className="flex items-center justify-between px-1 pt-1">
        <Link href="/" aria-label="Geri" className="text-foreground"><ChevronLeft size={28} strokeWidth={1.8} /></Link>
        <div className="flex items-center gap-1 rounded-full bg-[#FFF3E0] px-2.5 py-1 text-orange-500">
          <Flame size={22} fill="currentColor" />
          <span className="text-[15px] font-bold">26</span>
        </div>
      </header>

      <div className="relative px-1 pt-3 [perspective:1400px]">
        <div className="pointer-events-none absolute inset-x-6 top-5 h-[560px] rotate-[3deg] rounded-[20px] border border-border/60 bg-white shadow-sm" />
        <div className="pointer-events-none absolute inset-x-3 top-3 h-[560px] -rotate-[2deg] rounded-[20px] border border-border/60 bg-white shadow-sm" />

        <div
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onClick={() => { if (Math.abs(dragX) < 10) setFlipped((value) => !value); }}
          style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)`, transition: dragging ? "none" : "transform .28s ease" }}
          className="relative z-10 min-h-[560px] cursor-grab select-none touch-pan-y active:cursor-grabbing"
        >
          <div
            className="relative min-h-[560px] w-full [transform-style:preserve-3d]"
            style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", transition: "transform 520ms cubic-bezier(.2,.75,.25,1)" }}
          >
            {/* FRONT: target + example, no translation, no icons */}
            <div className="absolute inset-0 flex flex-col rounded-[20px] border border-border/50 bg-white px-5 pb-6 pt-5 text-center shadow-card [backface-visibility:hidden]">
              <div className="relative mx-auto h-48 w-full max-w-[280px] overflow-hidden rounded-[18px] bg-[#F0F7FA]">
                <Image
                  src={image}
                  alt={card.target}
                  fill
                  priority
                  sizes="(max-width: 640px) 90vw, 400px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }}
                />
              </div>
              <div className="mt-5 flex flex-1 flex-col">
                <div className="inline-flex items-center justify-center gap-2 text-[28px] font-medium text-[#333]">
                  <SpeakButton text={card.target} size={26} rate={rate} />
                  <span>{card.target}</span>
                </div>
                {card.phonetic && <p className="mt-1 text-sm text-muted">{card.phonetic}</p>}
                <div className="my-4 h-px bg-border" />
                {card.example && <ExampleLine example={card.example} target={card.target} rate={rate} />}
              </div>
            </div>

            {/* BACK: translation above, same content + icons */}
            <div
              className="absolute inset-0 flex flex-col rounded-[20px] border border-border/50 bg-white px-5 pb-16 pt-5 text-center shadow-card [backface-visibility:hidden]"
              style={{ transform: "rotateY(180deg)" }}
            >
              <div className="relative mx-auto h-48 w-full max-w-[280px] overflow-hidden rounded-[18px] bg-[#F0F7FA]">
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 90vw, 400px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }}
                />
              </div>
              <div className="mt-4 flex flex-1 flex-col">
                <p className="text-[14px] text-muted">{card.translation || "—"}</p>
                <div className="mt-1 inline-flex items-center justify-center gap-2 text-[28px] font-medium text-[#333]">
                  <SpeakButton text={card.target} size={26} rate={rate} />
                  <span>{card.target}</span>
                </div>
                <div className="my-4 h-px bg-border" />
                {card.example && <ExampleLine example={card.example} target={card.target} rate={rate} />}
                {showExampleTranslation && card.example_translation && (
                  <p className="mt-3 text-left text-sm text-muted">{card.example_translation}</p>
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

        <div className="pointer-events-none absolute -left-1 top-20 z-20 rounded-xl bg-red-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX < -35 ? Math.min(1, Math.abs(dragX) / 100) : 0 }}>TEKRAR ET</div>
        <div className="pointer-events-none absolute -right-1 top-20 z-20 rounded-xl bg-green-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX > 35 ? Math.min(1, dragX / 100) : 0 }}>ÖĞRENDİM</div>
      </div>

      <div className="flex items-center justify-between px-4 pt-3">
        <button type="button" aria-label="Ses ayarları" title="Yavaş ses" onClick={() => setSlowAudio((value) => !value)} className={`text-muted ${slowAudio ? "text-accent" : ""}`}>
          <Settings size={24} strokeWidth={1.6} />
        </button>
        <div className="flex items-center gap-5 text-muted">
          <button type="button" aria-label="Yazma modu" onClick={() => setFlipped(true)}><Keyboard size={24} strokeWidth={1.6} /></button>
          <button type="button" aria-label="Dinle" onClick={() => speak()}><Mic size={24} strokeWidth={1.6} /></button>
        </div>
        <Link href="/cards/new" aria-label="Yeni kart" className="text-foreground"><Plus size={28} strokeWidth={1.8} /></Link>
      </div>

      {message && <p role="alert" className="text-center text-sm text-red-600">{message}</p>}
      <WordDetailModal open={detailOpen} onClose={() => setDetailOpen(false)} word={detailWord} />
    </div>
  );
}

function CardIcons({ cardId, onDefinition, onTranslation }: { cardId: string; onDefinition: () => void; onTranslation: () => void }) {
  return (
    <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-9 text-icon-blue">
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
