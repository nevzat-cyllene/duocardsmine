"use client";

import Image from "next/image";
import Link from "next/link";
import { PointerEvent, useMemo, useState } from "react";
import { BookOpen, Check, ChevronLeft, Flame, Keyboard, Languages, MessageCircle, Mic, Pencil, Plus, Settings } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { WordDetailModal } from "@/components/word-detail-modal";
import { speakText } from "@/lib/speech";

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
    speakText(value || "", { rate: slowAudio ? 0.65 : 1 });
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
      </div>
    );
  }

  const image = card.image_url || imageFor(card.target);

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <header className="flex items-center justify-between px-1 pt-1">
        <Link href="/" aria-label="Geri" className="text-foreground"><ChevronLeft size={29} /></Link>
        <div className="flex items-center gap-2 text-orange-500"><Flame size={31} fill="currentColor" /><span className="text-lg font-bold">0</span></div>
      </header>

      <div className="flex items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <span>← tekrar et</span>
        <span>{index + 1} / {cards.length}</span>
        <span>öğrendim →</span>
      </div>

      <div className="relative px-1 pt-2 [perspective:1400px]">
        <div className="pointer-events-none absolute inset-x-7 top-6 h-[620px] rotate-3 rounded-[2rem] border border-border bg-surface shadow-sm" />
        <div className="pointer-events-none absolute inset-x-4 top-4 h-[620px] -rotate-2 rounded-[2rem] border border-border bg-surface shadow-sm" />
        <div
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onClick={() => { if (Math.abs(dragX) < 10) setFlipped((value) => !value); }}
          style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)`, transition: dragging ? "none" : "transform .28s ease" }}
          className="relative z-10 min-h-[620px] cursor-grab select-none touch-pan-y active:cursor-grabbing"
        >
          <div className="relative min-h-[620px] w-full [transform-style:preserve-3d]" style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", transition: "transform 600ms cubic-bezier(.2,.75,.25,1)" }}>
            <div className="absolute inset-0 rounded-[2rem] border border-border bg-surface px-6 py-8 text-center shadow-soft [backface-visibility:hidden]">
              <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-3xl bg-sky-50 dark:bg-sky-950">
                <Image
                  src={image}
                  alt={card.target}
                  fill
                  priority
                  sizes="(max-width: 640px) 90vw, 560px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }}
                />
              </div>
              <div className="pt-5">
                <p className="text-sm text-muted">{card.translation || ""}</p>
                <div className="mt-1 inline-flex items-center gap-2 text-[29px] font-medium">
                  <SpeakButton text={card.target} size={27} rate={slowAudio ? 0.65 : 1} />
                  <span>{card.target}</span>
                </div>
                {card.phonetic && <p className="mt-1 text-sm text-muted">{card.phonetic}</p>}
                <div className="my-5 h-px bg-border" />
                {card.example && (
                  <div className="flex items-start gap-2 text-left text-[16px] leading-7">
                    <SpeakButton text={card.example} size={22} className="mt-1" label="Cümleyi dinle" rate={slowAudio ? 0.65 : 1} />
                    <span>{card.example}</span>
                  </div>
                )}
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
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[2rem] border border-border bg-surface px-8 text-center shadow-soft [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
              <div className="relative flex h-36 w-36 items-center justify-center overflow-hidden rounded-3xl bg-sky-50 dark:bg-sky-950">
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes="144px"
                  className="object-cover"
                  onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }}
                />
              </div>
              <h1 className="mt-6 text-4xl font-bold text-accent">{card.translation || "Çeviri yok"}</h1>
              {card.definition && <p className="mt-5 max-w-sm text-[15px] leading-7 text-muted">{card.definition}</p>}
              {card.example_translation && <p className="mt-5 rounded-2xl bg-background p-4 text-sm leading-6">{card.example_translation}</p>}
              <p className="mt-8 text-xs text-muted">Karta dokunarak geri dön</p>
            </div>
          </div>
        </div>
        <div className="pointer-events-none absolute -left-1 top-24 z-20 rounded-xl bg-red-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX < -35 ? Math.min(1, Math.abs(dragX) / 100) : 0 }}>TEKRAR ET</div>
        <div className="pointer-events-none absolute -right-1 top-24 z-20 rounded-xl bg-green-500 px-3 py-2 text-xs font-bold text-white" style={{ opacity: dragX > 35 ? Math.min(1, dragX / 100) : 0 }}>ÖĞRENDİM</div>
      </div>

      <div className="flex items-center justify-between px-8 pt-2">
        <button type="button" aria-label="Ses ayarları" title="Yavaş ses" onClick={() => setSlowAudio((value) => !value)} className={`flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface ${slowAudio ? "text-accent" : "text-muted"}`}>
          <Settings size={22} />
        </button>
        <button type="button" aria-label="Yazma modu" title="Yazma modu" onClick={() => setFlipped(true)} className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface text-muted">
          <Keyboard size={23} />
        </button>
        <button type="button" aria-label="Konuşma modu" title="Kelimeyi dinle" onClick={() => speak()} className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface text-muted">
          <Mic size={23} />
        </button>
        <Link href="/cards/new" aria-label="Yeni kart" title="Yeni kart" className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface text-foreground">
          <Plus size={27} />
        </Link>
      </div>

      {message && <p role="alert" className="text-center text-sm text-red-600">{message}</p>}

      <WordDetailModal open={detailOpen} onClose={() => setDetailOpen(false)} word={detailWord} />
    </div>
  );
}

function CardIcons({ cardId, onDefinition, onTranslation }: { cardId: string; onDefinition: () => void; onTranslation: () => void }) {
  return (
    <div className="absolute bottom-7 left-0 right-0 flex items-center justify-center gap-8 text-sky-400">
      <button type="button" aria-label="Sözlük anlamı" title="Sözlük anlamı" onClick={(event) => { event.stopPropagation(); onDefinition(); }} className="transition active:scale-90 hover:scale-110">
        <BookOpen size={25} />
      </button>
      <button type="button" aria-label="Cümle çevirisi" title="Cümle çevirisi" onClick={(event) => { event.stopPropagation(); onTranslation(); }} className="transition active:scale-90 hover:scale-110">
        <Languages size={25} />
      </button>
      <Link href={`/cards/${cardId}`} aria-label="AI kelime çalışma alanı" title="AI kelime çalışma alanı" onClick={(event) => event.stopPropagation()} className="transition active:scale-90 hover:scale-110">
        <MessageCircle size={25} />
      </Link>
      <Link href={`/cards/${cardId}/edit`} aria-label="Kartı düzenle" title="Kartı düzenle" onClick={(event) => event.stopPropagation()} className="transition active:scale-90 hover:scale-110">
        <Pencil size={25} />
      </Link>
    </div>
  );
}
