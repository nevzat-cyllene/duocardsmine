"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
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
  const { language } = useLanguage();
  const { flash } = useSaveToast();
  // Start on pointerdown (not click) so audio begins before finger lifts.
  const playedByPointerRef = useRef(false);

  function guard(event: MouseEvent | PointerEvent) {
    if (!stopPropagation) return;
    event.stopPropagation();
  }

  function play() {
    const value = (text || "").trim();
    if (!value) return;
    unlockSpeech();
    if (cloze) {
      speakClozePrompt(value, { lang, rate, force: true });
      return;
    }
    const result = speakText(value, { lang, rate, force: true });
    if (!result.ok && result.code === "KU_UNSUPPORTED") {
      flash(t(language, "ttsKuUnsupported"));
    }
  }

  return (
    <button
      type="button"
      aria-label={label || `Play ${text}`}
      title={label || "Dinle"}
      onPointerDown={(event) => {
        guard(event);
        if (event.button !== 0) return;
        unlockSpeech();
        playedByPointerRef.current = true;
        play();
      }}
      onPointerUp={guard}
      onClick={(event) => {
        guard(event);
        // Keyboard / accessibility: click without a prior pointerdown play.
        if (playedByPointerRef.current) {
          playedByPointerRef.current = false;
          return;
        }
        play();
      }}
      className={`speak-btn inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <Volume2 size={size} strokeWidth={2.1} />
    </button>
  );
}
