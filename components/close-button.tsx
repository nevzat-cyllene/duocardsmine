"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

/** DuoCards-style close (X) that returns to the previous screen, or a fallback route. */
export function CloseButton({ fallbackHref = "/" }: { fallbackHref?: string }) {
  const router = useRouter();
  const { language } = useLanguage();
  return (
    <button
      type="button"
      aria-label={t(language, "close")}
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
      className="flex h-10 w-10 items-center justify-center text-[#5F6B75] transition active:scale-90"
    >
      <X size={26} strokeWidth={1.8} />
    </button>
  );
}
