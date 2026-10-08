"use client";

import { useEffect } from "react";

/**
 * Keeps the installed PWA on the latest deploy without reinstalling.
 * - Checks for a new /sw.js on load, focus, and every 60s
 * - Activates waiting workers immediately
 * - Reloads once when the new worker takes control
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let refreshing = false;
    function onControllerChange() {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    async function registerAndWatch() {
      try {
        // New path so older SW versions that cache-first'd /sw.js cannot block updates.
        const registration = await navigator.serviceWorker.register("/pwa-sw.js", {
          scope: "/",
          updateViaCache: "none",
        });

        const nudgeWaiting = () => {
          if (registration.waiting) {
            registration.waiting.postMessage("SKIP_WAITING");
          }
        };

        nudgeWaiting();

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") {
              // New worker ready — activate even if an older one is controlling the page.
              if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
              else installing.postMessage("SKIP_WAITING");
            }
          });
        });

        const check = () => {
          void registration.update().then(() => nudgeWaiting()).catch(() => undefined);
        };

        check();
        const interval = window.setInterval(check, 60_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") check();
        };
        const onFocus = () => check();
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", onFocus);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", onFocus);
        };
      } catch {
        return undefined;
      }
    }

    let cleanup: (() => void) | undefined;
    void registerAndWatch().then((fn) => {
      cleanup = fn;
    });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      cleanup?.();
    };
  }, []);

  return null;
}
