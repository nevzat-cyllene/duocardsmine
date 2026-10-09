"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { CardThumb } from "@/components/use-card-image";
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
            <CardThumb
              target={card.target}
              stored={card.image_url}
              meaningHint={card.translation}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-1">
              <SpeakButton text={card.target} size={16} stopPropagation className="justify-self-center self-center" />
              <p className="truncate text-[15px] font-bold leading-5 text-[#333]">{card.target}</p>
              <span aria-hidden className="h-0" />
              <p className="truncate text-[14px] font-medium leading-5 text-[#333]">{card.translation || "—"}</p>
              {card.example ? (
                <>
                  <span aria-hidden className="h-0" />
                  <p className="prose-sentence mt-0.5 line-clamp-3 text-[14px] leading-5 text-[#9E9E9E]">{card.example}</p>
                </>
              ) : null}
            </div>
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
