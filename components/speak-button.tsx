"use client";

import type { MouseEvent, PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { prefetchSpeech, speakText, unlockSpeech } from "@/lib/speech";

type SpeakButtonProps = {
  text: string;
  label?: string;
  size?: number;
  className?: string;
  lang?: string;
  rate?: number;
  stopPropagation?: boolean;
};

export function SpeakButton({ text, label, size = 22, className = "", lang, rate, stopPropagation = true }: SpeakButtonProps) {
  function guard(event: MouseEvent | PointerEvent) {
    if (!stopPropagation) return;
    event.stopPropagation();
  }

  return (
    <button
      type="button"
      aria-label={label || `Play ${text}`}
      title={label || "Dinle"}
      onPointerDown={(event) => {
        guard(event);
        unlockSpeech();
        void prefetchSpeech(text, { lang });
      }}
      onPointerUp={guard}
      onClick={(event) => {
        guard(event);
        speakText(text, { lang, rate });
      }}
      className={`speak-btn inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <Volume2 size={size} strokeWidth={2.1} />
    </button>
  );
}
