"use client";

import { useEffect, useState } from "react";

const KEY = "cyllene-boot-splash-seen-v5";
const HOLD_MS = 2400;
const FADE_MS = 520;

type Phase = "show" | "out" | "gone";

/**
 * React-owned splash only. Never mutate/remove layout DOM from outside —
 * that caused insertBefore/removeChild NotFoundError.
 */
export function BootSplash() {
  const [phase, setPhase] = useState<Phase>("show");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let fadeTimer = 0;
    let goneTimer = 0;
    let raf = 0;
    let raf2 = 0;

    try {
      if (window.sessionStorage.getItem(KEY) === "1") {
        setPhase("gone");
        return;
      }
    } catch {
      /* private mode */
    }

    // Double rAF so CSS keyframes always start after first paint (not skipped on hydrate).
    raf = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setReady(true));
    });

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
      window.cancelAnimationFrame(raf);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(goneTimer);
    };
  }, []);

  if (phase === "gone") return null;

  const classes = [
    ready ? "boot-splash-ready" : "",
    phase === "out" ? "boot-splash-out" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div id="boot-splash" aria-hidden="true" className={classes || undefined}>
      <div className="boot-splash-by">
        <span className="boot-splash-by-prefix">by</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="boot-splash-by-logo"
          src="/brand/cyllene-tech-wordmark.png"
          alt="Cyllene Tech"
          width={172}
          height={78}
          decoding="async"
          fetchPriority="high"
        />
      </div>
      <span className="boot-splash-line" />
    </div>
  );
}
