"use client";

import { FormEvent, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  Languages,
  MessageCircleMore,
  Pencil,
  Send,
  Volume2,
  X,
} from "lucide-react";
import { CardFaceIcon } from "@/components/card-face-icon";
import { highlightTarget } from "@/lib/highlight";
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

function GhostWord({
  text,
  onSpeak,
  size = 18,
}: {
  text: string;
  onSpeak: () => void;
  size?: number;
}) {
  return (
    <div className="flex items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onSpeak();
        }}
        className="text-[#90CAF9]/70 transition active:scale-90"
        aria-label="Play"
      >
        <Volume2 size={16} strokeWidth={2} />
      </button>
      <span
        className="select-none font-medium tracking-wide text-[#CFD8DC]"
        style={{
          fontSize: size,
          filter: "blur(2.4px)",
          opacity: 0.42,
        }}
      >
        {text}
      </span>
    </div>
  );
}

export function TypingCheck({
  open,
  target,
  translation,
  example,
  iconKey,
  meaningHint,
  partOfSpeech,
  language,
  lang,
  rate,
  draft,
  onDraftChange,
  result,
  onClose,
  onSubmit,
  onClearResult,
  onDefinition,
  onEdit,
}: {
  open: boolean;
  target: string;
  translation?: string | null;
  example?: string | null;
  iconKey?: string | null;
  meaningHint?: string | null;
  partOfSpeech?: string | null;
  language: "tr" | "en";
  lang: string;
  rate: number;
  draft: string;
  onDraftChange: (value: string) => void;
  result: { score: number; typed: string } | null;
  onClose: () => void;
  onSubmit: () => void;
  onClearResult: () => void;
  onDefinition?: () => void;
  onEdit?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = typeof document !== "undefined";
  const pass = result ? isSpellingPass(result.score) : false;
  const revealed = Boolean(result);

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

  function handleSubmit(event?: FormEvent) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!draft.trim()) return;
    onSubmit();
  }

  function playTarget() {
    unlockSpeech();
    speakText(target, { lang, rate, force: true });
  }

  function playExample() {
    if (!example?.trim()) return;
    unlockSpeech();
    speakText(example, { lang, rate, force: true });
  }

  const panel = (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#F5F7FA]"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="mx-auto flex h-full w-full max-w-[420px] flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4">
        <header className="flex shrink-0 items-center justify-between px-1 py-2">
          <button
            type="button"
            aria-label={language === "tr" ? "Geri" : "Back"}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-start text-[#333]"
          >
            <span className="text-[28px] leading-none font-light">‹</span>
          </button>
          <span className="h-8 w-8" aria-hidden />
        </header>

        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-x-5 top-3 bottom-1 rotate-[2.2deg] rounded-[22px] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.05)]" />
          <div className="absolute inset-x-3 top-2 bottom-0 -rotate-[1.4deg] rounded-[22px] bg-white shadow-[0_1px_6px_rgba(0,0,0,0.06)]" />

          <div className="relative flex h-full flex-col overflow-hidden rounded-[24px] border border-[#E2E7ED] bg-white px-5 pb-5 pt-6 text-center shadow-[0_6px_22px_rgba(38,50,56,0.09)]">
            <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
              <div className="mt-2 shrink-0">
                <CardFaceIcon
                  iconKey={iconKey}
                  target={target}
                  meaningHint={meaningHint || translation}
                  partOfSpeech={partOfSpeech}
                  size="back"
                />
              </div>

              <div className="mt-5 w-full max-w-[20rem]">
                {revealed ? (
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={playTarget}
                      className="text-[#64B5F6] transition active:scale-90"
                      aria-label="Play"
                    >
                      <Volume2 size={18} strokeWidth={2.1} />
                    </button>
                    <p className="text-[20px] font-medium text-[#9AA3AD]">{target}</p>
                  </div>
                ) : (
                  <GhostWord text={target} onSpeak={playTarget} size={18} />
                )}

                <p className="mt-2 text-[26px] font-bold leading-tight text-[#333]">
                  {translation?.trim() || "—"}
                </p>

                <div className="mx-auto my-3 h-px w-10 bg-[#E5EBF0]" />

                {example?.trim() ? (
                  revealed ? (
                    <div className="flex items-start justify-center gap-1.5 px-1">
                      <button
                        type="button"
                        onClick={playExample}
                        className="mt-0.5 shrink-0 text-[#64B5F6] transition active:scale-90"
                        aria-label="Play example"
                      >
                        <Volume2 size={16} strokeWidth={2.1} />
                      </button>
                      <p className="text-left text-[14.5px] font-medium leading-[1.45] text-[#4A4A4A]">
                        {highlightTarget(example, target).map((part, i) =>
                          part.highlight ? (
                            <span key={i} className="text-[#FF9800]">
                              {part.text}
                            </span>
                          ) : (
                            <span key={i}>{part.text}</span>
                          ),
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-start justify-center gap-1.5 px-2">
                      <button
                        type="button"
                        onClick={playExample}
                        className="mt-0.5 shrink-0 text-[#90CAF9]/70 transition active:scale-90"
                        aria-label="Play example"
                      >
                        <Volume2 size={15} strokeWidth={2} />
                      </button>
                      <p
                        className="select-none text-left text-[13.5px] font-medium leading-[1.45] text-[#CFD8DC]"
                        style={{ filter: "blur(2.2px)", opacity: 0.4 }}
                      >
                        {example}
                      </p>
                    </div>
                  )
                ) : null}

                <div className="mt-4 flex items-center justify-center gap-5 text-[#64B5F6]">
                  <button
                    type="button"
                    aria-label="Definition"
                    onClick={onDefinition}
                    className="transition active:scale-90"
                  >
                    <BookOpen size={20} strokeWidth={1.7} />
                  </button>
                  <span className="opacity-50" aria-hidden>
                    <Languages size={20} strokeWidth={1.7} />
                  </span>
                  <span className="opacity-50" aria-hidden>
                    <MessageCircleMore size={20} strokeWidth={1.7} />
                  </span>
                  <button
                    type="button"
                    aria-label="Edit"
                    onClick={onEdit}
                    className="transition active:scale-90"
                  >
                    <Pencil size={20} strokeWidth={1.7} />
                  </button>
                </div>
              </div>

              <div className="mt-auto w-full pt-8">
                {revealed ? (
                  <p
                    className={`text-center text-[22px] font-semibold ${
                      pass
                        ? "text-[#43A047]"
                        : (result?.score ?? 0) >= 70
                          ? "text-[#F9A825]"
                          : "text-[#E53935]"
                    }`}
                  >
                    {result?.typed || target}
                  </p>
                ) : (
                  <form onSubmit={handleSubmit} className="w-full">
                    <input
                      ref={inputRef}
                      value={draft}
                      onChange={(event) => onDraftChange(event.target.value)}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete="off"
                      enterKeyHint="done"
                      placeholder=""
                      className="w-full border-0 bg-transparent text-center text-[22px] font-medium text-[#42A5F5] caret-[#42A5F5] outline-none placeholder:text-[#B3E5FC]"
                    />
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-center gap-10 pb-3 pt-5">
          {revealed ? (
            <>
              {!pass ? (
                <button
                  type="button"
                  onClick={onClearResult}
                  aria-label={language === "tr" ? "Tekrar yaz" : "Type again"}
                  className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#42A5F5] shadow-[0_4px_14px_rgba(38,50,56,0.12)] transition active:scale-95"
                >
                  <Send size={22} strokeWidth={2.1} className="-translate-x-px translate-y-px" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#9AA3AD] shadow-[0_4px_14px_rgba(38,50,56,0.12)] transition active:scale-95"
              >
                <X size={26} strokeWidth={2} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={() => handleSubmit()}
                aria-label={language === "tr" ? "Gönder" : "Submit"}
                className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#42A5F5] shadow-[0_4px_14px_rgba(38,50,56,0.12)] transition active:scale-95 disabled:opacity-35"
              >
                <Send size={22} strokeWidth={2.1} className="-translate-x-px translate-y-px" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#9AA3AD] shadow-[0_4px_14px_rgba(38,50,56,0.12)] transition active:scale-95"
              >
                <X size={26} strokeWidth={2} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(panel, document.body);
}
