"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Premium chat typewriter for short roleplay replies.
 * One timeout chain — no stream cost, respects reduced motion.
 */
export function RoleplayTypewriter({
  text,
  active,
  onDone,
  onTick,
  className = "whitespace-pre-wrap text-[14px] leading-6 text-[#2F343A]",
  /** 1 = default pace; 2 = half speed (delays ×2). */
  speed = 1,
}: {
  text: string;
  active: boolean;
  onDone?: () => void;
  onTick?: () => void;
  className?: string;
  speed?: number;
}) {
  const [shown, setShown] = useState(() => (active ? 0 : text.length));
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  const onTickRef = useRef(onTick);
  onDoneRef.current = onDone;
  onTickRef.current = onTick;

  useEffect(() => {
    doneRef.current = false;

    if (!active) {
      setShown(text.length);
      return;
    }

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce || text.length <= 1) {
      setShown(text.length);
      if (!doneRef.current) {
        doneRef.current = true;
        onDoneRef.current?.();
      }
      return;
    }

    setShown(0);
    let i = 0;
    let timer = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      i += 1;
      setShown(i);
      onTickRef.current?.();
      if (i >= text.length) {
        if (!doneRef.current) {
          doneRef.current = true;
          onDoneRef.current?.();
        }
        return;
      }
      const just = text[i - 1] || "";
      const pace = Math.max(0.5, speed);
      const delay =
        (/[.!?…]/.test(just)
          ? 120
          : /[,;:]/.test(just)
            ? 55
            : just === " "
              ? 26
              : 18) * pace;
      timer = window.setTimeout(tick, delay);
    };

    timer = window.setTimeout(tick, 36 * Math.max(0.5, speed));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active, text, speed]);

  const visible = text.slice(0, shown);
  const typing = active && shown < text.length;

  return (
    <p className={className}>
      {visible}
      {typing ? <span className="roleplay-caret" aria-hidden /> : null}
    </p>
  );
}
