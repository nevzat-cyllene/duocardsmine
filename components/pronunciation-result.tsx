"use client";

import { X } from "lucide-react";
import { isPronunciationPass, isUnlimitedTries } from "@/lib/pronunciation";

export function PronunciationResult({
  open,
  score,
  heard,
  remainingTries,
  language,
  onClose,
}: {
  open: boolean;
  score: number;
  heard?: string;
  remainingTries: number;
  language: "tr" | "en";
  onClose: () => void;
}) {
  if (!open) return null;
  const pass = isPronunciationPass(score);
  const clamp = Math.max(0, Math.min(100, Math.round(score)));
  const ring = `conic-gradient(${pass ? "#43A047" : "#FB8C00"} ${clamp * 3.6}deg, #E8EEF2 0deg)`;
  const title = pass
    ? language === "tr"
      ? "Doğru!"
      : "Correct!"
    : language === "tr"
      ? "Tekrar dene"
      : "Try again";
  const unlimited = isUnlimitedTries(remainingTries);

  return (
    <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-3 pointer-events-none sm:bottom-6">
      <div
        role="dialog"
        aria-label={title}
        className="pointer-events-auto w-full max-w-sm overflow-hidden rounded-[18px] bg-white shadow-[0_12px_40px_rgba(38,50,56,0.18)]"
      >
        <div className="relative px-4 pb-4 pt-3.5">
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[#9AA3AD] transition active:scale-90"
          >
            <X size={18} strokeWidth={2} />
          </button>
          <p
            className={`pr-8 text-center text-[22px] font-bold ${
              pass ? "text-[#43A047]" : "text-[#FB8C00]"
            }`}
          >
            {title}
          </p>

          <div
            className={`mt-3 flex items-center gap-3 rounded-full px-3 py-2.5 ${
              pass ? "bg-[#E8F5E9]" : "bg-[#FFF3E0]"
            }`}
          >
            <p
              className={`flex-1 text-[12px] font-bold tracking-[0.06em] ${
                pass ? "text-[#2E7D32]" : "text-[#EF6C00]"
              }`}
            >
              {language === "tr" ? "TELAFFUZ SKORU" : "PRONUNCIATION SCORE"}
            </p>
            <div
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
              style={{ background: ring }}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[15px] font-bold text-[#333]">
                {clamp}
              </div>
            </div>
          </div>

          {heard ? (
            <p className="mt-2.5 text-center text-[13px] text-[#9AA3AD]">
              {language === "tr" ? "Duyulan:" : "Heard:"}{" "}
              <span className="font-medium text-[#555]">“{heard}”</span>
            </p>
          ) : (
            <p className="mt-2.5 text-center text-[13px] text-[#9AA3AD]">
              {language === "tr"
                ? "Ses anlaşılamadı — daha net söyle."
                : "Couldn't catch that — speak more clearly."}
            </p>
          )}

          {!unlimited ? (
            <p className="mt-2 text-center text-[12px] text-[#9AA3AD]">
              {language === "tr"
                ? `Kalan ücretsiz deneme: ${remainingTries}`
                : `Remaining free tries: ${remainingTries}`}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
