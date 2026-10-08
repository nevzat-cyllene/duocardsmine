"use client";

import type { MouseEvent, PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { speakClozePrompt, speakText, unlockSpeech } from "@/lib/speech";

type SpeakButtonProps = {
  text: string;
  label?: string;
  size?: number;
  className?: string;
  lang?: string;
  rate?: number;
  stopPropagation?: boolean;
  /** When true, `___` blanks play a drop beep instead of speaking an answer. */
  cloze?: boolean;
};

export function SpeakButton({
  text,
  label,
  size = 22,
  className = "",
  lang,
  rate,
  stopPropagation = true,
  cloze = false,
}: SpeakButtonProps) {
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
        if (cloze) speakClozePrompt(text, { lang, rate, force: true });
        else speakText(text, { lang, rate, force: true });
      }}
      onPointerUp={guard}
      onClick={guard}
      className={`speak-btn inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <Volume2 size={size} strokeWidth={2.1} />
    </button>
  );
}
