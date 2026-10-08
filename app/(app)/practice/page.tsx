"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Coffee, Headphones, ListChecks, MessageCircle, Mic, PenLine, RotateCcw, Shuffle } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

const modes = [
  { title: "ASK", text: "Ask tutor about anything", icon: MessageCircle },
  { title: "SPEAK", text: "Practice speaking without fear", icon: Mic },
  { title: "LISTEN", text: "Hear your cards on repeat", icon: Headphones },
  { title: "TEST", text: "Fill in the blanks", icon: ListChecks },
  { title: "COMPREHENSION", text: "Stories with your cards", icon: BookOpen },
  { title: "ROLEPLAY", text: "Practice in real-life scenarios", icon: Coffee },
  { title: "MATCH", text: "Match words with meanings", icon: Shuffle },
  { title: "MISTAKES", text: "Review your weak spots", icon: RotateCcw },
  { title: "SENTENCE BUILDER", text: "Build natural sentences", icon: PenLine },
];

export default function PracticePage() {
  const { language } = useLanguage();
  const router = useRouter();
  const tr = language === "tr";
  const localized: Record<string, string> = {
    ASK: "Her şeyi eğitmene sor",
    SPEAK: "Konuşma pratiği yap",
    LISTEN: "Kartlarını tekrar tekrar dinle",
    TEST: "Boşlukları doldur",
    COMPREHENSION: "Kartlarınla hikâyeler",
    ROLEPLAY: "Gerçek hayat senaryoları",
    MATCH: "Kelimeleri anlamlarıyla eşleştir",
    MISTAKES: "Zorlandığın kelimeleri tekrar et",
    "SENTENCE BUILDER": "Doğal cümleler kur",
  };

  useEffect(() => {
    router.prefetch("/practice/test");
    router.prefetch("/practice/match");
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
        {modes.map(({ title, text, icon: Icon }) => (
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
              <p className="mt-0.5 text-[13px] leading-5 text-[#757575]">{tr ? localized[title] : text}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
