"use client";

import Link from "next/link";
import { Infinity, Layers3, Mic2, X } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

export function PremiumUpsell({
  open,
  onClose,
  reason = "quota",
}: {
  open: boolean;
  onClose: () => void;
  reason?: "quota" | "generic";
}) {
  const { language } = useLanguage();
  if (!open) return null;

  const perks = [
    { icon: Mic2, label: t(language, "premiumBulletVoice") },
    { icon: Layers3, label: t(language, "premiumBulletCards") },
    { icon: Infinity, label: t(language, "premiumBulletSupport") },
  ] as const;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0F172A]/45 px-3 pb-4 pt-8 backdrop-blur-[2px] sm:items-center sm:px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t(language, "premiumUpsellTitle")}
    >
      <div
        className="relative w-full max-w-[400px] overflow-hidden rounded-[24px] bg-white shadow-[0_28px_80px_rgba(15,23,42,0.28)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative overflow-hidden bg-[#0B4F8A] px-6 pb-7 pt-5 text-white">
          <button
            type="button"
            aria-label={t(language, "back")}
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full p-2 text-white/80 transition hover:bg-white/10"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
          <p className="text-[11px] font-semibold tracking-[0.2em] text-white/70">PREMIUM</p>
          <h2 className="mt-2 max-w-[16ch] text-[24px] font-semibold leading-tight tracking-tight">
            {t(language, "premiumUpsellTitle")}
          </h2>
          <p className="mt-2 max-w-[32ch] text-[13px] leading-5 text-white/80">
            {reason === "quota" ? t(language, "premiumQuotaBody") : t(language, "premiumUpsellBody")}
          </p>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="space-y-1">
            {perks.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-start gap-3 rounded-2xl px-1 py-2.5"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F1FB] text-[#1565C0]">
                  <Icon size={18} strokeWidth={1.7} />
                </span>
                <p className="pt-1.5 text-[14px] leading-5 text-[#334155]">{label}</p>
              </div>
            ))}
          </div>

          <Link
            href="/premium"
            onClick={onClose}
            className="inline-flex h-12 w-full items-center justify-center rounded-2xl bg-[#1565C0] text-[15px] font-semibold text-white transition active:scale-[0.99]"
          >
            {t(language, "premiumGoCta")}
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-full items-center justify-center text-[13px] font-medium text-[#64748B]"
          >
            {t(language, "premiumMaybeLater")}
          </button>
        </div>
      </div>
    </div>
  );
}
