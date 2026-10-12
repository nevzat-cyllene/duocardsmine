"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SpeakButton } from "@/components/speak-button";

/** Single standard for every card speaker. Do not invent per-card sizes/gaps. */
export const SPEAK_ICON_SIZE = 18;
export const SPEAK_GAP_PX = 2;

type CenteredSpeakTextProps = {
  /** Visible text (may wrap onto following centered lines). */
  text: string;
  /** Audio to play (defaults to `text`). */
  speak?: string;
  rate?: number;
  lang?: string;
  fontSize?: number;
  textClassName?: string;
  label?: string;
  /** Extra node under the spoken lines (e.g. translation). */
  footer?: ReactNode;
  maxWidthClass?: string;
  /** Keep the whole phrase on one line when it fits (front-face targets). */
  preferSingleLine?: boolean;
};

/**
 * Standard learn-card speak layout:
 * - Text centered on the card axis
 * - Speaker 2px left of the first letter, on the first-line midline
 * - Icon always SPEAK_ICON_SIZE
 * - Long text splits so the first line never wraps (no gap / skew bugs)
 */
export function CenteredSpeakText({
  text,
  speak,
  rate,
  lang,
  fontSize = 22,
  textClassName = "font-medium leading-snug tracking-normal text-[#333]",
  label,
  footer,
  maxWidthClass = "max-w-[20rem]",
  preferSingleLine = false,
}: CenteredSpeakTextProps) {
  const full = (text || "").trim();
  const audio = (speak || full).trim();
  const measureRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const words0 = full.split(/\s+/).filter(Boolean);
  const [firstLine, setFirstLine] = useState(full);
  const [restLine, setRestLine] = useState("");

  const split = useCallback(() => {
    const row = measureRef.current;
    const probe = probeRef.current;
    if (!row || !probe || !full) {
      setFirstLine(full);
      setRestLine("");
      return;
    }

    const words = full.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      setFirstLine(full);
      setRestLine("");
      return;
    }

    // Speaker hangs into px-7 padding — text may use the full measure width.
    const available = Math.max(48, row.clientWidth);

    // Front-face targets: keep 2–4 word phrases on one line whenever they fit.
    if (preferSingleLine || words.length <= 4) {
      probe.textContent = full;
      if (probe.offsetWidth <= available) {
        setFirstLine(full);
        setRestLine("");
        return;
      }
    }

    let fit = 0;
    for (let i = 1; i <= words.length; i += 1) {
      probe.textContent = words.slice(0, i).join(" ");
      if (probe.offsetWidth <= available) fit = i;
      else break;
    }
    if (fit <= 0) fit = 1;
    if (fit >= words.length) {
      setFirstLine(full);
      setRestLine("");
      return;
    }
    setFirstLine(words.slice(0, fit).join(" "));
    setRestLine(words.slice(fit).join(" "));
  }, [full, preferSingleLine]);

  useEffect(() => {
    split();
    const row = measureRef.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => split());
    ro.observe(row);
    return () => ro.disconnect();
  }, [split]);

  if (!full) return null;

  return (
    <div className="w-full">
      <span
        ref={probeRef}
        aria-hidden
        className={`pointer-events-none invisible absolute whitespace-nowrap ${textClassName}`}
        style={{ fontSize }}
      />
      <div className="w-full px-7" aria-hidden>
        <div ref={measureRef} className={`mx-auto w-full ${maxWidthClass}`} />
      </div>

      <div className="w-full px-7">
        <p
          className={`relative mx-auto w-fit whitespace-nowrap ${textClassName}`}
          style={{ fontSize }}
        >
          <span
            className="absolute top-0 right-full inline-flex h-[1lh] shrink-0 items-center justify-center text-[#64B5F6]"
            style={{ marginRight: SPEAK_GAP_PX }}
          >
            <SpeakButton
              text={audio}
              size={SPEAK_ICON_SIZE}
              rate={rate}
              lang={lang}
              label={label}
            />
          </span>
          {firstLine}
        </p>
      </div>

      {restLine ? (
        <p
          className={`mx-auto mt-0.5 px-7 text-center ${maxWidthClass} ${textClassName}`}
          style={{ fontSize }}
        >
          {restLine}
        </p>
      ) : null}

      {footer}
    </div>
  );
}
