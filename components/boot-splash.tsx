"use client";

import { useEffect, useState } from "react";

const KEY = "cyllene-boot-splash-seen-v3";
const HOLD_MS = 2100;
const FADE_MS = 500;

type Phase = "show" | "out" | "gone";

/**
 * React-owned splash only. Never mutate/remove layout DOM from outside —
 * that caused insertBefore/removeChild NotFoundError.
 */
export function BootSplash() {
  const [phase, setPhase] = useState<Phase>("show");

  useEffect(() => {
    let fadeTimer = 0;
    let goneTimer = 0;

    try {
      if (window.sessionStorage.getItem(KEY) === "1") {
        setPhase("gone");
        return;
      }
    } catch {
      /* private mode */
    }

    fadeTimer = window.setTimeout(() => {
      setPhase("out");
      goneTimer = window.setTimeout(() => {
        setPhase("gone");
        try {
          window.sessionStorage.setItem(KEY, "1");
        } catch {
          /* ignore */
        }
      }, FADE_MS);
    }, HOLD_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(goneTimer);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      id="boot-splash"
      aria-hidden="true"
      className={phase === "out" ? "boot-splash-ready boot-splash-out" : "boot-splash-ready"}
    >
      <div className="boot-splash-by">
        <span className="boot-splash-by-prefix">by</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="boot-splash-by-logo"
          src="/brand/cyllene-tech-wordmark.png"
          alt="Cyllene Tech"
          width={260}
          height={72}
          decoding="async"
          fetchPriority="high"
        />
      </div>
      <span className="boot-splash-line" />
    </div>
  );
}
