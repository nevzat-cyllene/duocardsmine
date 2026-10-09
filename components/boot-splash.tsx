"use client";

import { useEffect } from "react";

const KEY = "cyllene-boot-splash-seen-v2";
const HOLD_MS = 1900;
const FADE_MS = 500;

/**
 * Fades out the typographic #boot-splash after a short beat.
 * Does not alter PWA install flow beyond paint-only overlay.
 */
export function BootSplashController() {
  useEffect(() => {
    const el = document.getElementById("boot-splash");
    if (!el) return;

    try {
      if (window.sessionStorage.getItem(KEY) === "1") {
        el.remove();
        return;
      }
    } catch {
      /* private mode */
    }

    el.classList.add("boot-splash-ready");
    const fadeTimer = window.setTimeout(() => {
      el.classList.add("boot-splash-out");
      window.setTimeout(() => {
        el.remove();
        try {
          window.sessionStorage.setItem(KEY, "1");
        } catch {
          /* ignore */
        }
      }, FADE_MS);
    }, HOLD_MS);

    return () => window.clearTimeout(fadeTimer);
  }, []);

  return null;
}
