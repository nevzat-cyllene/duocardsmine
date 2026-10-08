"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, Mic } from "lucide-react";
import { MammothAvatar } from "@/components/mammoth-avatar";
import { PracticeChatShell } from "@/components/practice-chat-shell";
import { SpeakButton } from "@/components/speak-button";
import { speakText } from "@/lib/speech";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { PracticeCard } from "@/lib/practice-types";
import { pickPracticeSet } from "@/lib/practice-priority";

export function SpeakSession({ cards }: { cards: PracticeCard[] }) {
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
          <h1 className="text-2xl font-bold">SPEAK</h1>
          <p className="mt-3 text-sm text-muted">{t(language, "addWordsFirst")}</p>
          <Link href="/cards/new" className="duo-btn mt-6">{t(language, "addWordCta")}</Link>
        </div>
      </div>
    );
  }

  return (
    <PracticeChatShell
      title="SPEAK"
      badge={<span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C8E6C9] text-[#2E7D32]"><Mic size={15} /></span>}
      footer={(
        <div className="space-y-2 p-2">
          <button type="button" onClick={() => speakText(card.target)} className="duo-btn !h-12">{t(language, "listenRepeat")}</button>
          <button type="button" onClick={() => { setIndex((value) => value + 1); setShowTranslation(false); }} className="w-full text-center text-sm font-semibold text-accent">{t(language, "nextWord")}</button>
        </div>
      )}
    >
      <div className="flex items-start gap-2">
        <MammothAvatar />
        <div className="max-w-[82%] overflow-hidden rounded-[16px] bg-white shadow-soft">
          <div className="px-3.5 py-4 text-center">
            <p className="text-[26px] font-semibold text-[#333]">{card.target}</p>
            {card.example && <p className="mt-3 text-left text-[14px] leading-6 text-[#555]">{card.example}</p>}
            <div className="mt-3 flex justify-center gap-4 text-icon-blue">
              <SpeakButton text={card.target} size={22} />
              <button type="button" aria-label="Translate" onClick={() => setShowTranslation((value) => !value)} className="transition active:scale-85">
                <Languages size={22} />
              </button>
            </div>
          </div>
          {showTranslation && (
            <div className="border-t border-[#E3F2FD] bg-[#F5FAFF] px-3.5 py-2.5 text-[13px] text-[#555]">
              {card.translation || "—"}
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-muted">{t(language, "micSoon")}</p>
    </PracticeChatShell>
  );
}
