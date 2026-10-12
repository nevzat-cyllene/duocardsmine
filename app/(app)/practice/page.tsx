"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Coffee, Headphones, ListChecks, MessageCircle, Mic, PenLine, RotateCcw, Shuffle, Type } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t, type MessageKey } from "@/lib/i18n";

const modes: Array<{ title: string; blurbKey: MessageKey; icon: typeof MessageCircle }> = [
  { title: "ASK", blurbKey: "practiceAsk", icon: MessageCircle },
  { title: "SPEAK", blurbKey: "practiceSpeak", icon: Mic },
  { title: "LISTEN", blurbKey: "practiceListen", icon: Headphones },
  { title: "TEST", blurbKey: "practiceTest", icon: ListChecks },
  { title: "COMPREHENSION", blurbKey: "practiceComprehension", icon: BookOpen },
  { title: "ROLEPLAY", blurbKey: "practiceRoleplay", icon: Coffee },
  { title: "MATCH", blurbKey: "practiceMatch", icon: Shuffle },
  { title: "FILL", blurbKey: "practiceFill", icon: Type },
  { title: "MISTAKES", blurbKey: "practiceMistakes", icon: RotateCcw },
  { title: "SENTENCE BUILDER", blurbKey: "practiceSentenceBuilder", icon: PenLine },
];

export default function PracticePage() {
  const { language } = useLanguage();
  const router = useRouter();

  useEffect(() => {
    router.prefetch("/practice/test");
    router.prefetch("/practice/match");
    router.prefetch("/practice/fill");
    router.prefetch("/practice/ask");
    router.prefetch("/practice/listen");
    router.prefetch("/practice/speak");
    router.prefetch("/practice/roleplay");
  }, [router]);

  return (
    <div className="space-y-3">
      <header className="-mx-3 bg-white px-5 pb-4 pt-3 text-center shadow-sm">
        <h1 className="text-[22px] font-bold tracking-wide text-[#333]">{t(language, "practice")}</h1>
      </header>

      <div className="space-y-2.5">
        {modes.map(({ title, blurbKey, icon: Icon }) => (
          <Link
            href={`/practice/${title.toLowerCase().replaceAll(" ", "-")}`}
            key={title}
            prefetch
            className="flex items-center gap-4 rounded-[16px] bg-white px-4 py-3.5 shadow-soft transition active:scale-[.99]"
          >
            <div className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[#E8F5E9]">
              <Icon size={32} strokeWidth={1.7} className="text-[#43A047]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold uppercase tracking-wide text-[#333]">{title}</h2>
              <p className="mt-0.5 text-[13px] leading-5 text-[#757575]">{t(language, blurbKey)}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
