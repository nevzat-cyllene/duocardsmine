"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
};

function imageFor(target: string) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target}, no text`)}`;
}

export function LibraryList({ cards }: { cards: Card[] }) {
  if (!cards.length) {
    return (
      <div className="rounded-[16px] bg-white px-6 py-14 text-center shadow-soft">
        <h2 className="text-lg font-semibold">Henüz kart yok</h2>
        <p className="mt-2 text-sm text-muted">İlk kelimeni eklediğinde burada görünecek.</p>
        <Link href="/cards/new" className="duo-btn mt-6 inline-flex w-auto px-8">Kelime ekle</Link>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
      {cards.map((card) => (
        <Link
          key={card.id}
          href={`/cards/${card.id}`}
          className="flex items-center gap-3 border-b border-border/70 px-3 py-2.5 last:border-0 transition active:bg-background"
        >
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-sky-50">
            <Image src={card.image_url || imageFor(card.target)} alt="" fill sizes="44px" className="object-cover" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <SpeakButton text={card.target} size={16} stopPropagation />
              <p className="truncate text-[15px] font-bold text-[#333]">{card.target}</p>
            </div>
            <p className="truncate pl-5 text-[13px] text-[#666]">{card.translation || "—"}</p>
            {card.example && <p className="mt-0.5 line-clamp-1 pl-5 text-[11px] text-muted">{card.example}</p>}
          </div>
        </Link>
      ))}
    </div>
  );
}

export function LibraryHeader() {
  return (
    <header className="flex items-center justify-between px-1">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Library</p>
        <h1 className="text-[22px] font-bold text-[#333]">Your words</h1>
      </div>
      <Link href="/cards/new" className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-white shadow-md">
        <Plus size={22} />
      </Link>
    </header>
  );
}
