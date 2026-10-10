"use client";

import { Crown, Mail, MessageCircle, X } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import {
  SUPPORT_EMAIL,
  SUPPORT_WHATSAPP_DISPLAY,
  mailtoSupportUrl,
  whatsappSupportUrl,
} from "@/lib/support";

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

  const waText =
    language === "ku"
      ? "Silav, ez dixwazim Premium endametiya CylleneCards."
      : language === "en"
        ? "Hi, I'd like CylleneCards Premium membership."
        : "Merhaba, CylleneCards Premium üyelik hakkında bilgi almak istiyorum.";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0B1220]/55 px-4 pb-6 pt-10 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t(language, "premiumUpsellTitle")}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-[22px] bg-[#F7F4EE] shadow-[0_24px_80px_rgba(11,18,32,0.35)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="absolute inset-x-0 top-0 h-28 bg-[radial-gradient(120%_80%_at_20%_0%,#E8D5A8_0%,transparent_55%),linear-gradient(180deg,#1A2332_0%,#243044_100%)]" />
        <button
          type="button"
          aria-label={t(language, "back")}
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-full bg-white/10 p-1.5 text-white/90 backdrop-blur"
        >
          <X size={18} strokeWidth={1.8} />
        </button>

        <div className="relative px-6 pb-6 pt-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C4A35A] text-[#1A2332] shadow-lg">
            <Crown size={28} strokeWidth={1.7} />
          </div>
          <p className="mt-4 text-center text-[11px] font-semibold tracking-[0.18em] text-[#C4A35A]">
            CYLLENECARDS PREMIUM
          </p>
          <h2 className="mt-2 text-center text-[22px] font-semibold tracking-tight text-[#1A2332]">
            {t(language, "premiumUpsellTitle")}
          </h2>
          <p className="mt-2 text-center text-[14px] leading-6 text-[#5C6570]">
            {reason === "quota"
              ? t(language, "premiumQuotaBody")
              : t(language, "premiumUpsellBody")}
          </p>

          <div className="mt-5 space-y-2 rounded-2xl bg-white/80 p-4 ring-1 ring-[#E6DFD2]">
            <p className="text-[13px] font-medium text-[#1A2332]">{t(language, "premiumIncludes")}</p>
            <ul className="space-y-1.5 text-[13px] leading-5 text-[#5C6570]">
              <li>· {t(language, "premiumBulletVoice")}</li>
              <li>· {t(language, "premiumBulletCards")}</li>
              <li>· {t(language, "premiumBulletSupport")}</li>
            </ul>
          </div>

          <div className="mt-5 grid gap-2.5">
            <a
              href={whatsappSupportUrl(waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1A2332] px-4 py-3.5 text-[14px] font-semibold text-[#F7F4EE] transition active:scale-[0.99]"
            >
              <MessageCircle size={18} strokeWidth={1.8} />
              WhatsApp · {SUPPORT_WHATSAPP_DISPLAY}
            </a>
            <a
              href={mailtoSupportUrl(
                "CylleneCards Premium",
                waText,
              )}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-[14px] font-semibold text-[#1A2332] ring-1 ring-[#D9D1C3] transition active:scale-[0.99]"
            >
              <Mail size={18} strokeWidth={1.8} />
              {SUPPORT_EMAIL}
            </a>
          </div>
          <p className="mt-4 text-center text-[11px] leading-4 text-[#8A929C]">
            {t(language, "premiumUpsellFootnote")}
          </p>
        </div>
      </div>
    </div>
  );
}
