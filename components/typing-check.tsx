"use client";

import { FormEvent, MouseEvent, PointerEvent, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check, Volume2, X } from "lucide-react";
import { normalizeSpeech, textSimilarity } from "@/lib/pronunciation";
import { speakText, unlockSpeech } from "@/lib/speech";

export function scoreSpelling(expected: string, typed: string) {
  const a = normalizeSpeech(expected);
  const b = normalizeSpeech(typed);
  if (!a || !b) return 0;
  if (a === b) return 100;
  return textSimilarity(expected, typed);
}

export function isSpellingPass(score: number) {
  return score >= 95;
}

export function TypingCheck({
  open,
  target,
  translation,
  language,
  lang,
  rate,
  draft,
  onDraftChange,
  result,
  onClose,
  onSubmit,
  onClearResult,
}: {
  open: boolean;
  target: string;
  translation?: string | null;
  language: "tr" | "en";
  lang: string;
  rate: number;
  draft: string;
  onDraftChange: (value: string) => void;
  result: { score: number; typed: string } | null;
  onClose: () => void;
  onSubmit: () => void;
  onClearResult: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = typeof document !== "undefined";

  useEffect(() => {
    if (!open || result) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(id);
  }, [open, result, target]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!draft.trim()) return;
    onSubmit();
  }

  function replay(event: MouseEvent | PointerEvent) {
    event.preventDefault();
    event.stopPropagation();
    unlockSpeech();
    speakText(target, { lang, rate, force: true });
  }

  const panel = result ? (
    <ResultPanel
      language={language}
      target={target}
      result={result}
      onClose={onClose}
      onClearResult={onClearResult}
    />
  ) : (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-16"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-[#1a2330]/25 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={language === "tr" ? "Yazım kontrolü" : "Spelling check"}
        className="relative z-10 w-full max-w-sm overflow-hidden rounded-[18px] bg-white shadow-[0_16px_48px_rgba(38,50,56,0.22)]"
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

          <p className="pr-8 text-center text-[15px] font-bold tracking-[0.04em] text-[#42A5F5]">
            {language === "tr" ? "KELİMEYİ YAZ" : "TYPE THE WORD"}
          </p>

          <p className="mt-2 text-center text-[18px] font-semibold leading-snug text-[#333]">
            {translation?.trim() ||
              (language === "tr" ? "Dinle ve yaz" : "Listen and type")}
          </p>

          <button
            type="button"
            onClick={replay}
            className="mx-auto mt-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1E88E5] transition active:scale-90"
            aria-label={language === "tr" ? "Kelimeyi dinle" : "Play the word"}
          >
            <Volume2 size={22} strokeWidth={2.1} />
          </button>

          <form onSubmit={handleSubmit} className="mt-3.5 flex items-center gap-2">
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              enterKeyHint="done"
              placeholder={language === "tr" ? "Yaz…" : "Type…"}
              className="h-12 min-w-0 flex-1 rounded-full border border-[#E2E8F0] bg-[#F7FAFC] px-4 text-[16px] text-[#333] outline-none transition placeholder:text-[#B0B8C1] focus:border-[#90CAF9] focus:bg-white focus:shadow-[0_0_0_3px_rgba(66,165,245,0.18)]"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label={language === "tr" ? "Kontrol et" : "Check"}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#42A5F5] text-white shadow-[0_6px_18px_rgba(66,165,245,0.35)] transition active:scale-95 disabled:opacity-40"
            >
              <Check size={22} strokeWidth={2.4} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return createPortal(panel, document.body);
}

function ResultPanel({
  language,
  target,
  result,
  onClose,
  onClearResult,
}: {
  language: "tr" | "en";
  target: string;
  result: { score: number; typed: string };
  onClose: () => void;
  onClearResult: () => void;
}) {
  const pass = isSpellingPass(result.score);
  const clamp = Math.max(0, Math.min(100, Math.round(result.score)));
  const ring = `conic-gradient(${pass ? "#43A047" : "#FB8C00"} ${clamp * 3.6}deg, #E8EEF2 0deg)`;
  const title = pass
    ? language === "tr"
      ? "Doğru!"
      : "Correct!"
    : language === "tr"
      ? "Tekrar dene"
      : "Try again";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-16"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-[#1a2330]/25 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={title}
        className="relative z-10 w-full max-w-sm overflow-hidden rounded-[18px] bg-white shadow-[0_16px_48px_rgba(38,50,56,0.22)]"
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
              {language === "tr" ? "YAZIM SKORU" : "SPELLING SCORE"}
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

          {result.typed ? (
            <p className="mt-2.5 text-center text-[13px] text-[#9AA3AD]">
              {language === "tr" ? "Yazdığın:" : "You typed:"}{" "}
              <span className="font-medium text-[#555]">“{result.typed}”</span>
            </p>
          ) : null}

          {!pass ? (
            <p className="mt-1.5 text-center text-[13px] text-[#9AA3AD]">
              {language === "tr" ? "Doğru yazım:" : "Correct spelling:"}{" "}
              <span className="font-semibold text-[#333]">{target}</span>
            </p>
          ) : null}

          <button
            type="button"
            onClick={onClearResult}
            className="mt-3 w-full rounded-full bg-[#EEF2F6] py-2.5 text-[14px] font-semibold text-[#555] transition active:scale-[0.98]"
          >
            {language === "tr" ? "Tekrar yaz" : "Type again"}
          </button>
        </div>
      </div>
    </div>
  );
}
