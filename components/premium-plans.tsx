"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Check, Crown } from "lucide-react";
import { SupportSheet } from "@/components/support-sheet";
import { useLanguage } from "@/components/language-provider";
import { FREE_KU_MONTHLY_LIMIT, FREE_KU_WEEKLY_LIMIT } from "@/lib/ku-quota";
import { FREE_TO_LEARN_LIMIT } from "@/lib/plan-limits";
import { t, tFill } from "@/lib/i18n";

export function PremiumPlans() {
  const { language } = useLanguage();
  const [supportOpen, setSupportOpen] = useState(false);

  return (
    <div className="mx-auto max-w-md space-y-5 pb-8">
      <Link href="/profile" className="inline-flex items-center gap-2 text-sm text-muted">
        <ArrowLeft size={18} />
        {t(language, "back")}
      </Link>

      <header className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1A2332] text-[#C4A35A]">
          <Crown size={28} strokeWidth={1.7} />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{t(language, "premiumPlansTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t(language, "premiumPlansHint")}</p>
      </header>

      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
          {t(language, "freePlan")}
        </p>
        <ul className="mt-3 space-y-2 text-[14px] text-[#475569]">
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#94A3B8]" />
            {tFill(language, "planFreeCards", { limit: FREE_TO_LEARN_LIMIT })}
          </li>
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#94A3B8]" />
            {tFill(language, "planFreeKu", {
              week: FREE_KU_WEEKLY_LIMIT,
              month: FREE_KU_MONTHLY_LIMIT,
            })}
          </li>
        </ul>
      </section>

      <section className="rounded-[20px] border border-[#C4A35A]/40 bg-[#F7F4EE] p-5 shadow-sm">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#C4A35A]">
          Premium
        </p>
        <ul className="mt-3 space-y-2 text-[14px] text-[#1A2332]">
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#C4A35A]" />
            {t(language, "premiumBulletCards")}
          </li>
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#C4A35A]" />
            {t(language, "premiumBulletVoice")}
          </li>
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-[#C4A35A]" />
            {t(language, "premiumBulletSupport")}
          </li>
        </ul>

        <button
          type="button"
          onClick={() => setSupportOpen(true)}
          className="mt-5 inline-flex w-full items-center justify-center rounded-2xl bg-[#1A2332] px-4 py-3.5 text-[14px] font-semibold text-[#F7F4EE] transition active:scale-[0.99]"
        >
          {t(language, "premiumGoCta")}
        </button>
        <p className="mt-3 text-center text-[11px] leading-4 text-[#8A929C]">
          {t(language, "premiumPaymentSoon")}
        </p>
      </section>

      <SupportSheet
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        defaultKind="request"
      />
    </div>
  );
}
