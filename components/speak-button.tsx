"use client";

import { Volume2 } from "lucide-react";
import { speakText } from "@/lib/speech";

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
  return (
    <button
      type="button"
      aria-label={label || `Play ${text}`}
      title={label || "Dinle"}
      onClick={(event) => {
        if (stopPropagation) event.stopPropagation();
        speakText(text, { lang, rate });
      }}
      className={`speak-btn inline-flex shrink-0 items-center justify-center text-sky-400 ${className}`}
    >
      <Volume2 size={size} strokeWidth={2.1} />
    </button>
  );
}
