"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Infinity,
  Layers3,
  Loader2,
  Mic2,
  Sparkles,
} from "lucide-react";
import { SupportSheet } from "@/components/support-sheet";
import { useLanguage } from "@/components/language-provider";
import { FREE_KU_MONTHLY_LIMIT, FREE_KU_WEEKLY_LIMIT } from "@/lib/ku-quota";
import { FREE_TO_LEARN_LIMIT } from "@/lib/plan-limits";
import { t, tFill } from "@/lib/i18n";

export function PremiumPlans() {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [supportOpen, setSupportOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");

  async function joinWaitlist() {
    if (joining || joined) return;
    setJoining(true);
    setError("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "request",
          message: "Premium waitlist — notify when payments open.",
          uiLanguage: language,
          nativeLanguage,
          studyLanguage: targetLanguage,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || t(language, "supportSendFailed"));
      setJoined(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t(language, "supportSendFailed"));
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pb-10">
      <Link
        href="/profile"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B]"
      >
        <ArrowLeft size={16} />
        {t(language, "back")}
      </Link>

      <header className="space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#1565C0]">PREMIUM</p>
        <h1 className="text-[28px] font-semibold tracking-tight text-[#0F172A]">
          {t(language, "premiumPlansTitle")}
        </h1>
        <p className="max-w-[36ch] text-[14px] leading-6 text-[#64748B]">
          {t(language, "premiumPlansHint")}
        </p>
      </header>

      <section className="overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#F1F5F9] px-5 py-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            {t(language, "freePlan")}
          </p>
          <p className="mt-1 text-[20px] font-semibold text-[#0F172A]">{t(language, "freePlanName")}</p>
        </div>
        <ul className="space-y-3 px-5 py-4 text-[14px] leading-5 text-[#475569]">
          <li className="flex gap-2.5">
            <Check size={16} className="mt-0.5 shrink-0 text-[#94A3B8]" strokeWidth={2} />
            {tFill(language, "planFreeCards", { limit: FREE_TO_LEARN_LIMIT })}
          </li>
          <li className="flex gap-2.5">
            <Check size={16} className="mt-0.5 shrink-0 text-[#94A3B8]" strokeWidth={2} />
            {tFill(language, "planFreeKu", {
              week: FREE_KU_WEEKLY_LIMIT,
              month: FREE_KU_MONTHLY_LIMIT,
            })}
          </li>
        </ul>
      </section>

      <section className="overflow-hidden rounded-[22px] border border-[#1565C0]/25 bg-white shadow-[0_12px_40px_rgba(21,101,192,0.08)]">
        <div className="bg-[#0B4F8A] px-5 py-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/70">
                Premium
              </p>
              <p className="mt-1 text-[22px] font-semibold tracking-tight">
                {t(language, "premiumPlanName")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
              <Sparkles size={12} strokeWidth={1.8} />
              {t(language, "premiumSoonBadge")}
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-white/80">{t(language, "premiumPaymentSoon")}</p>
        </div>

        <ul className="space-y-1 px-4 py-3">
          {[
            { icon: Mic2, label: t(language, "premiumBulletVoice") },
            { icon: Layers3, label: t(language, "premiumBulletCards") },
            { icon: Infinity, label: t(language, "premiumBulletSupport") },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-start gap-3 rounded-xl px-1 py-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F1FB] text-[#1565C0]">
                <Icon size={16} strokeWidth={1.7} />
              </span>
              <span className="pt-1 text-[14px] leading-5 text-[#334155]">{label}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-2 px-5 pb-5 pt-1">
          {joined ? (
            <div className="rounded-2xl bg-[#ECFDF5] px-4 py-3.5 text-center">
              <p className="text-[14px] font-semibold text-[#047857]">{t(language, "premiumWaitlistDone")}</p>
              <p className="mt-1 text-[12px] leading-4 text-[#059669]">
                {t(language, "premiumWaitlistDoneHint")}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void joinWaitlist()}
              disabled={joining}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1565C0] text-[15px] font-semibold text-white transition active:scale-[0.99] disabled:opacity-70"
            >
              {joining ? <Loader2 size={18} className="animate-spin" /> : null}
              {joining ? t(language, "premiumWaitlistJoining") : t(language, "premiumWaitlistCta")}
            </button>
          )}
          {error ? (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-700">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="inline-flex h-10 w-full items-center justify-center text-[13px] font-medium text-[#64748B]"
          >
            {t(language, "premiumAskSupport")}
          </button>
        </div>
      </section>

      <SupportSheet
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        defaultKind="request"
      />
    </div>
  );
}
