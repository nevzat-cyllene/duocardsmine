"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import { Volume2 } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import { readLearnOptions } from "@/lib/learn-options";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { speakClozePrompt, speakText, unlockSpeech } from "@/lib/speech";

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
    // #region agent log
    fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
      body: JSON.stringify({
        sessionId: "2bacad",
        runId: "post-fix",
        hypothesisId: "TTS",
        location: "speak-button.tsx:play",
        message: "SpeakButton play",
        data: {
          speechLang,
          targetLanguage,
          nativeLanguage,
          useNativeLang,
          sample: value.slice(0, 40),
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    if (cloze) {
      speakClozePrompt(value, { lang: speechLang, rate, force: true });
      return;
    }
    const result = speakText(value, { lang: speechLang, rate, force: true });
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
