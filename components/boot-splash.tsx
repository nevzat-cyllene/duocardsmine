"use client";

import { useEffect, useState } from "react";

export const BOOT_SPLASH_KEY = "cyllene-boot-splash-seen-v7";
const HOLD_MS = 700;
const FADE_MS = 320;

type Phase = "show" | "out" | "gone";

function alreadySeen() {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(BOOT_SPLASH_KEY) === "1";
  } catch {
    return true;
  }
}

function markAppAlive() {
  if (typeof window === "undefined") return;
  try {
    window.__cylleneAppAlive = true;
    // CSS-only / React-owned hide — never document.remove() on layout nodes.
    window.__cylleneHideColdPaint?.();
    sessionStorage.removeItem("cyllene-cold-reload");
    sessionStorage.removeItem("cyllene-chunk-reload");
    sessionStorage.removeItem("cyllene-app-err-reload");
    sessionStorage.removeItem("cyllene-global-err-reload");
  } catch {
    /* ignore */
  }
}

declare global {
  interface Window {
    __cylleneAppAlive?: boolean;
    __cylleneHideColdPaint?: () => void;
  }
}

/**
 * React-owned splash only. Never mutate/remove layout DOM from outside —
 * that caused insertBefore/removeChild NotFoundError.
 * Refresh / return visits: no splash (starts gone on server+client).
 * First visit only: short branded intro after mount.
 */
export function BootSplash() {
  const [phase, setPhase] = useState<Phase>("gone");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // React mounted — kill the SSR cold-paint immediately so the app is usable.
    markAppAlive();

    if (alreadySeen()) return;

    let fadeTimer = 0;
    let goneTimer = 0;
    let raf = 0;
    let raf2 = 0;

    setPhase("show");
    raf = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setReady(true));
    });

    fadeTimer = window.setTimeout(() => {
      setPhase("out");
      goneTimer = window.setTimeout(() => {
        setPhase("gone");
        try {
          window.sessionStorage.setItem(BOOT_SPLASH_KEY, "1");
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
