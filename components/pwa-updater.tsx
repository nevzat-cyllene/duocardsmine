"use client";

import { useEffect } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** 1229350 pattern — last known-installable registration. */
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;

/**
 * Installable SW only. Chrome's own ⋮ / Android install UI.
 * Never preventDefault (that hid native Install).
 * Never hard-reload (that ate the install event).
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    // #region agent log
    const dbg = (hypothesisId: string, message: string, data: Record<string, unknown> = {}) => {
      fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
        body: JSON.stringify({
          sessionId: "7474a2",
          runId: "install-1229350",
          hypothesisId,
          location: "pwa-updater.tsx",
          message,
          data,
          timestamp: Date.now(),
        }),
      }).catch(() => {});
    };
    dbg("B", "PwaUpdater mount", {
      href: window.location.href,
      standalone: window.matchMedia("(display-mode: standalone)").matches,
    });
    // #endregion

    let cancelled = false;

    async function register() {
      try {
        const existing = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          existing.map(async (reg) => {
            const script =
              reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
            if (script && !script.includes("/pwa-sw.js") && !script.includes("/api/pwa-sw")) {
              await reg.unregister().catch(() => undefined);
            }
          }),
        );

        if (cancelled) return;

        const registration = await navigator.serviceWorker.register(SW_URL, {
          scope: "/",
          updateViaCache: "none",
        });
        // #region agent log
        dbg("D", "SW register ok", {
          sw: SW_URL,
          controller: navigator.serviceWorker.controller?.scriptURL || null,
        });
        // #endregion

        if (registration.waiting) {
          registration.waiting.postMessage("SKIP_WAITING");
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && registration.waiting) {
              registration.waiting.postMessage("SKIP_WAITING");
            }
          });
        });

        const softUpdate = () => {
          void registration.update().catch(() => undefined);
        };
        softUpdate();
        const interval = window.setInterval(softUpdate, 60_000);
        return () => window.clearInterval(interval);
      } catch {
        return undefined;
      }
    }

    let cleanup: (() => void) | undefined;
    void register().then((fn) => {
      cleanup = fn;
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}
