"use client";

import Link from "next/link";
import { Languages, Sparkles } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { LanguageFlag } from "@/components/language-flag";
import { t } from "@/lib/i18n";
import { APP_LANGUAGE_LABELS, appLanguageLabel } from "@/lib/language-labels";
import { isStudyLanguageReady } from "@/lib/study-language-support";

/**
 * Full-page stand-in when the active study language is not ready yet.
 * Keeps chrome consistent — no broken dictionary / half UI.
 */
export function StudyLanguageGate({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { language, targetLanguage } = useLanguage();
  if (isStudyLanguageReady(targetLanguage)) return null;

  const label = appLanguageLabel(targetLanguage, language);
  const flag = APP_LANGUAGE_LABELS[targetLanguage]?.flag || "🏳️";

  return (
    <div
      className={
        compact
          ? "rounded-[18px] border border-[#E2E8F0] bg-white px-5 py-8 text-center shadow-sm"
          : "mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-5 py-10 text-center"
      }
      role="status"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#4338CA]">
        <Sparkles size={26} strokeWidth={1.7} />
      </div>
      <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-[#475569]">
        <LanguageFlag flag={flag} alt={label} size={14} />
        {label}
      </div>
      <h1 className="mt-4 text-[22px] font-bold tracking-tight text-[#1E293B]">
        {t(language, "studyLangSoonTitle")}
      </h1>
      <p className="mt-2 max-w-sm text-[14px] leading-6 text-[#64748B]">
        {t(language, "studyLangSoonBody")}
      </p>
      <ul className="mt-5 w-full max-w-sm space-y-2 rounded-2xl bg-[#F8FAFC] px-4 py-3 text-left text-[13px] leading-5 text-[#475569]">
        <li>· {t(language, "studyLangSoonBulletReady")}</li>
        <li>· {t(language, "studyLangSoonBulletUi")}</li>
        <li>· {t(language, "studyLangSoonBulletSoon")}</li>
      </ul>
      <div className="mt-6 flex w-full max-w-sm flex-col gap-2">
        <Link
          href="/settings/languages"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#1565C0] px-4 text-[14px] font-semibold text-white transition active:scale-[0.99]"
        >
          <Languages size={18} strokeWidth={1.8} />
          {t(language, "studyLangChangeCta")}
        </Link>
        <Link
          href="/"
          className="inline-flex h-11 items-center justify-center rounded-2xl text-[13px] font-medium text-[#64748B]"
        >
          {t(language, "back")}
        </Link>
      </div>
    </div>
  );
}
