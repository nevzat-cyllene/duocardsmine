"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import { readLearnOptions } from "@/lib/learn-options";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { prefetchSpeech, speakClozePrompt, speakText, unlockSpeech } from "@/lib/speech";

type SpeakButtonProps = {
  text: string;
  label?: string;
  size?: number;
  className?: string;
  /** BCP-47 override. Defaults to the user's current target/study language. */
  lang?: string;
  /** When set, speak in native language (e.g. Turkish gloss) instead of study language. */
  useNativeLang?: boolean;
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
  useNativeLang = false,
  rate,
  stopPropagation = true,
  cloze = false,
}: SpeakButtonProps) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { flash } = useSaveToast();
  // Start on pointerdown (not click) so audio begins before finger lifts.
  const playedByPointerRef = useRef(false);

  useEffect(() => {
    const onKuFailed = () => flash(t(language, "ttsKuUnsupported"));
    window.addEventListener("duocards:ku-tts-failed", onKuFailed);
    return () => window.removeEventListener("duocards:ku-tts-failed", onKuFailed);
  }, [flash, language]);

  function resolvedLang() {
    if (lang) return lang;
    const accent = readLearnOptions().accent;
    const code = useNativeLang ? nativeLanguage : targetLanguage;
    return appLangToSpeechLang(code, accent);
  }

  function guard(event: MouseEvent | PointerEvent) {
    if (!stopPropagation) return;
    event.stopPropagation();
  }

  function play() {
    const value = (text || "").trim();
    if (!value) return;
    const speechLang = resolvedLang();
    unlockSpeech();
    if (cloze) {
      speakClozePrompt(value, { lang: speechLang, rate, force: true });
      return;
    }
    const result = speakText(value, { lang: speechLang, rate, force: true });
    if (!result.ok && result.code === "KU_UNSUPPORTED") {
      flash(t(language, "ttsKuUnsupported"));
    }
  }

  function warm() {
    const value = (text || "").trim();
    if (!value) return;
    void prefetchSpeech(value, { lang: resolvedLang(), rate });
  }

  return (
    <button
      type="button"
      aria-label={label || `Play ${text}`}
      title={label || "Dinle"}
      onPointerEnter={warm}
      onFocus={warm}
      onPointerDown={(event) => {
        guard(event);
        if (event.button !== 0) return;
        unlockSpeech();
        warm();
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
