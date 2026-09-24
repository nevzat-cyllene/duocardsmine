"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { NewCardForm } from "@/components/new-card-form";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

export default function NewCardPage() {
  const { language } = useLanguage();
  return (
    <div className="min-h-screen bg-[#F5F8FA] -mx-3 px-0 pb-6 sm:-mx-4">
      <header className="flex items-center justify-between bg-transparent px-4 py-3">
        <Link href="/" aria-label={t(language, "back")} className="text-[#9AA3AD]"><ChevronLeft size={28} /></Link>
        <h1 className="text-[16px] font-bold tracking-wide text-[#333]">{t(language, "addWord")}</h1>
        <span className="w-7" />
      </header>
      <NewCardForm />
    </div>
  );
}
