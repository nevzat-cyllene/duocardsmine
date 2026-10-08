"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Headphones, Languages } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet } from "@/lib/practice-priority";

export function ListenSession({ cards }: { cards: PracticeCard[] }) {
  const { language } = useLanguage();
  const queue = useMemo(
    () => pickPracticeSet(cards, Math.min(20, cards.length), { bandMultiplier: 2.4 }),
    [cards],
  );
  const [index, setIndex] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);
  const card = queue[index % Math.max(queue.length, 1)];

  if (!queue.length) {
    return (
      <div className="space-y-5 text-center">
        <Link href="/practice" className="flex items-center gap-2 text-left text-sm text-muted"><ArrowLeft size={18} /> {t(language, "practice")}</Link>
        <div className="rounded-[16px] bg-white px-6 py-12 shadow-soft">
          <h1 className="text-2xl font-bold">LISTEN</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "addWordsFirst")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">{t(language, "addWordCta")}</Link>
        </div>
      </div>
    );
  }

  return (
    <PracticeChatShell
      title="LISTEN"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]"><Headphones size={15} /></span>}
      footer={(
        <div className="flex gap-2 p-2">
          <button type="button" onClick={() => { setIndex((value) => Math.max(0, value - 1)); setShowTranslation(false); }} className="duo-btn !h-11 !text-sm bg-white !text-[#333] border border-border shadow-none">{t(language, "prev")}</button>
          <button type="button" onClick={() => { setIndex((value) => value + 1); setShowTranslation(false); }} className="duo-btn !h-11 !text-sm">{t(language, "next")}</button>
        </div>
      )}
    >
      <div className="flex items-start gap-2">
        <MammothAvatar />
        <div className="max-w-[82%] overflow-hidden rounded-[16px] bg-white shadow-soft">
          <div className="px-3.5 py-3">
            <p className="text-[18px] font-semibold text-[#333]">{card.target}</p>
            {card.example && <p className="mt-2 text-[14px] leading-6 text-[#555]">{card.example}</p>}
            <div className="mt-3 flex gap-3 text-icon-blue">
              <SpeakButton text={card.example || card.target} size={20} />
              <button type="button" aria-label="Translate" onClick={() => setShowTranslation((value) => !value)} className="transition active:scale-85">
                <Languages size={20} />
              </button>
            </div>
          </div>
          {showTranslation && (
            <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
              <p className="font-medium">{card.translation || "—"}</p>
              {card.example_translation && <p className="mt-1">{card.example_translation}</p>}
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-muted">{(index % queue.length) + 1} / {queue.length}</p>
    </PracticeChatShell>
  );
}
