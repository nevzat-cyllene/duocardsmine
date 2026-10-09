"use client";

import { useEffect } from "react";

const KEY = "cyllene-boot-splash-seen-v1";
const HOLD_MS = 1700;
const FADE_MS = 420;

/**
 * Removes the inline #boot-splash after a short “by Cyllene Tech” beat.
 * Does not touch PWA install / manifest — paint-only overlay.
 */
export function BootSplashController() {
  useEffect(() => {
    const el = document.getElementById("boot-splash");
    if (!el) return;

    // Same session: skip instantly (no flash on in-app navigations).
    try {
      if (window.sessionStorage.getItem(KEY) === "1") {
        el.remove();
        return;
      }
    } catch {
      /* private mode */
    }

    // Animation may already be started by the inline first-paint script.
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
