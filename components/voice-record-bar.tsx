"use client";

import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import {
  cancelVoiceRecorder,
  readAnalyserLevels,
  startVoiceRecorder,
  stopVoiceRecorder,
  transcribeVoiceBlob,
  type VoiceRecorder,
} from "@/lib/voice-record";

const MIN_MS = 400;
const MAX_MS = 30_000;
const BAR_COUNT = 32;

type VoiceRecordBarProps = {
  open: boolean;
  language: "tr" | "en";
  /** Whisper language hint */
  sttLanguage?: string;
  /** Whisper prompt bias (e.g. expected word) */
  prompt?: string;
  onCancel: () => void;
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
};

function formatTimer(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VoiceRecordBar({
  open,
  language,
  sttLanguage = "en",
  prompt,
  onCancel,
  onTranscript,
  onError,
}: VoiceRecordBarProps) {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.04));
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<VoiceRecorder | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const maxTimerRef = useRef(0);
  const startingRef = useRef(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function begin() {
      if (startingRef.current) return;
      startingRef.current = true;
      try {
        const session = await startVoiceRecorder();
        if (cancelled) {
          cancelVoiceRecorder(session);
          return;
        }
        sessionRef.current = session;
        setElapsed(0);

        const tick = () => {
          if (!sessionRef.current) return;
          setLevels(readAnalyserLevels(sessionRef.current.analyser, BAR_COUNT));
          setElapsed(Date.now() - sessionRef.current.startedAt);
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);

        timerRef.current = window.setInterval(() => {
          if (!sessionRef.current) return;
          setElapsed(Date.now() - sessionRef.current.startedAt);
        }, 250);

        maxTimerRef.current = window.setTimeout(() => {
          void confirm();
        }, MAX_MS);
      } catch {
        onError?.(
          language === "tr"
            ? "Mikrofona erişilemedi. Tarayıcı iznini kontrol et."
            : "Could not access the microphone. Check browser permission.",
        );
        onCancel();
      } finally {
        startingRef.current = false;
      }
    }

    void begin();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafRef.current);
      window.clearInterval(timerRef.current);
      window.clearTimeout(maxTimerRef.current);
      cancelVoiceRecorder(sessionRef.current);
      sessionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open/close lifecycle only
  }, [open]);

  async function confirm() {
    if (busy) return;
    const session = sessionRef.current;
    if (!session) return;
    if (Date.now() - session.startedAt < MIN_MS) {
      onError?.(
        language === "tr" ? "Biraz daha konuş, sonra onayla." : "Speak a bit longer, then confirm.",
      );
      return;
    }

    window.cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    window.clearTimeout(maxTimerRef.current);
    setBusy(true);
    sessionRef.current = null;

    try {
      const blob = await stopVoiceRecorder(session);
      if (blob.size < 800) {
        throw new Error("EMPTY");
      }
      const text = await transcribeVoiceBlob(blob, {
        language: sttLanguage,
        prompt,
      });
      onTranscript(text);
    } catch (error) {
      const msg =
        error instanceof Error && error.message === "EMPTY"
          ? language === "tr"
            ? "Ses algılanamadı. Tekrar dene."
            : "No speech detected. Try again."
          : language === "tr"
            ? "Ses yazıya çevrilemedi. Tekrar dene."
            : "Could not turn speech into text. Try again.";
      onError?.(msg);
      onCancel();
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (busy) return;
    window.cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    window.clearTimeout(maxTimerRef.current);
    cancelVoiceRecorder(sessionRef.current);
    sessionRef.current = null;
    onCancel();
  }

  if (!open) return null;

  const canConfirm = !busy && elapsed >= MIN_MS;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div
        className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-full bg-[#1565C0] px-2.5 py-2 shadow-[0_10px_32px_rgba(21,101,192,0.45)]"
        role="dialog"
        aria-label={language === "tr" ? "Ses kaydı" : "Voice recording"}
      >
        <button
          type="button"
          aria-label={language === "tr" ? "İptal" : "Cancel"}
          disabled={busy}
          onClick={discard}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-90 disabled:opacity-50"
        >
          <X size={20} strokeWidth={2.2} />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex h-8 items-end justify-between gap-[2px] px-1">
            {levels.map((level, index) => {
              const active = level > 0.12;
              const height = active ? Math.max(14, Math.round(level * 28)) : 3;
              return (
                <span
                  key={index}
                  className={`w-[3px] rounded-full ${active ? "bg-white" : "bg-white/35"}`}
                  style={{
                    height,
                    transition: "height 60ms linear",
                  }}
                />
              );
            })}
          </div>
          <p className="mt-0.5 text-center text-[11px] font-medium tracking-wide text-white/85">
            {busy
              ? language === "tr"
                ? "Yazıya çevriliyor…"
                : "Transcribing…"
              : formatTimer(elapsed)}
          </p>
        </div>

        <button
          type="button"
          aria-label={language === "tr" ? "Onayla" : "Confirm"}
          disabled={!canConfirm}
          onClick={() => void confirm()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#1565C0] transition active:scale-90 disabled:opacity-40"
        >
          {busy ? (
            <LoaderCircle size={20} className="animate-spin" strokeWidth={2.2} />
          ) : (
            <Check size={20} strokeWidth={2.6} />
          )}
        </button>
      </div>
    </div>
  );
}
