"use client";

import { useEffect } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Query-busted SW registration (installable pattern). */
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;
const FIRST_CLAIM_KEY = "pwa-first-claim-reload";

/**
 * Installable SW only — Chrome's own Install / Android install UI.
 * Never preventDefault (that hid native Install).
 *
 * First open: page is not controlled yet, so Chrome won't offer Install.
 * After the new SW claims, reload once so the tab is controlled and Install appears.
 * Later visits / updates: no reload.
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);

    // #region agent log
    const dbg = (hypothesisId: string, message: string, data: Record<string, unknown> = {}) => {
      fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
        body: JSON.stringify({
          sessionId: "7474a2",
          runId: "first-open",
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
      hadController,
      standalone: window.matchMedia("(display-mode: standalone)").matches,
    });
    // #endregion

    function onControllerChange() {
      // Only the cold first claim — never loop, never reload on normal updates.
      if (hadController) return;
      if (sessionStorage.getItem(FIRST_CLAIM_KEY) === "1") return;
      sessionStorage.setItem(FIRST_CLAIM_KEY, "1");
      // #region agent log
      dbg("H", "first SW claim → one reload for installability", {});
      // #endregion
      window.location.reload();
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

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
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      cleanup?.();
    };
  }, []);

  return null;
}
