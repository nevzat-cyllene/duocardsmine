"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { cardImageUrl } from "@/lib/card-image";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
};

export function LibraryList({ cards }: { cards: Card[] }) {
  const { language } = useLanguage();

  if (!cards.length) {
    return (
      <div className="rounded-[16px] bg-white px-6 py-14 text-center shadow-soft">
        <h2 className="text-lg font-semibold">{t(language, "noCardsYet")}</h2>
        <p className="mt-2 text-sm text-muted">{t(language, "noCardsHint")}</p>
        <Link href="/cards/new" className="duo-btn mt-6 inline-flex w-auto px-8">{t(language, "addWordCta")}</Link>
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
            <Image src={card.image_url || cardImageUrl(card.target, 240)} alt="" fill sizes="44px" className="object-cover" />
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
  const { language } = useLanguage();
  return (
    <header className="flex items-center justify-between px-1">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t(language, "libraryLabel")}</p>
        <h1 className="text-[22px] font-bold text-[#333]">{t(language, "yourWords")}</h1>
      </div>
      <Link href="/cards/new" className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-white shadow-md">
        <Plus size={22} />
      </Link>
    </header>
  );
}
