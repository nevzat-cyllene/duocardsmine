"use client";

import { useEffect } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;

/**
 * Register the installable SW after the app has painted.
 * No skipWaiting nudge and no controllerchange reload — those raced React on cold
 * start (PWA / first tab) and surfaced as “Application error” until manual refresh.
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    const register = () => {
      if (cancelled) return;
      void navigator.serviceWorker.register(SW_URL, {
        scope: "/",
        updateViaCache: "none",
      }).catch(() => undefined);
    };

    if (document.readyState === "complete") {
      window.setTimeout(register, 1500);
    } else {
      window.addEventListener("load", () => window.setTimeout(register, 1500), { once: true });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
