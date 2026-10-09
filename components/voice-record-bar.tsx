"use client";

import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { t } from "@/lib/i18n";
import {
  cancelVoiceRecorder,
  readAnalyserRms,
  startVoiceRecorder,
  stopVoiceRecorder,
  transcribeVoiceBlob,
  type VoiceRecorder,
} from "@/lib/voice-record";

const MIN_MS = 400;
const MAX_MS = 30_000;
const BAR_COUNT = 32;
const FLOOR = 0.04;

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

function flatLevels() {
  return Array.from({ length: BAR_COUNT }, () => FLOOR);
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
  const [levels, setLevels] = useState<number[]>(flatLevels);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<VoiceRecorder | null>(null);
  const historyRef = useRef<number[]>(flatLevels());
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const maxTimerRef = useRef(0);
  const startingRef = useRef(false);
  const sampleAccRef = useRef(0);
  const sampleCountRef = useRef(0);
  const lastPushRef = useRef(0);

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
        historyRef.current = flatLevels();
        setLevels(flatLevels());
        setElapsed(0);
        sampleAccRef.current = 0;
        sampleCountRef.current = 0;
        lastPushRef.current = Date.now();

        const tick = () => {
          if (!sessionRef.current) return;
          const rms = readAnalyserRms(sessionRef.current.analyser);
          sampleAccRef.current = Math.max(sampleAccRef.current, rms);
          sampleCountRef.current += 1;
          const now = Date.now();
          // ~12 columns/sec so speech notches scroll right→left over time.
          if (now - lastPushRef.current >= 80) {
            const sample =
              sampleCountRef.current > 0 ? sampleAccRef.current : FLOOR;
            const next = historyRef.current.slice(1);
            next.push(sample < 0.08 ? FLOOR : sample);
            historyRef.current = next;
            setLevels([...next]);
            sampleAccRef.current = 0;
            sampleCountRef.current = 0;
            lastPushRef.current = now;
          }
          setElapsed(now - sessionRef.current.startedAt);
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);

        timerRef.current = window.setInterval(() => {
          if (!sessionRef.current) return;
          setElapsed(Date.now() - sessionRef.current.startedAt);
        }, 250);

        maxTimerRef.current = window.setTimeout(() => {
          onError?.(t(language, "voiceMaxLength"));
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
        aria-label={t(language, "voiceRecording")}
      >
        <button
          type="button"
          aria-label={t(language, "voiceCancel")}
          disabled={busy}
          onClick={discard}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-90 disabled:opacity-50"
        >
          <X size={20} strokeWidth={2.2} />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex h-8 items-end justify-between gap-[2px] px-1">
            {levels.map((level, index) => {
              const active = level > 0.1;
              const height = active ? Math.max(10, Math.round(level * 28)) : 3;
              return (
                <span
                  key={index}
                  className={`w-[3px] rounded-full ${active ? "bg-white" : "bg-white/35"}`}
                  style={{ height }}
                />
              );
            })}
          </div>
          {/* Always show timer — never swap to “Transcribing…” */}
          <p className="mt-0.5 text-center text-[11px] font-medium tracking-wide text-white/85">
            {formatTimer(elapsed)}
          </p>
        </div>

        <button
          type="button"
          aria-label={t(language, "voiceConfirm")}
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
