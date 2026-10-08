"use client";

import { useEffect } from "react";

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

// Cache-bust registration per deploy; static file stays installable on Android.
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(CLIENT_BUILD)}`;

/**
 * Forces installed PWAs onto the latest Vercel deploy:
 * 1) Dynamic SW (bytes change every commit) + updateViaCache:none
 * 2) Poll /api/build — if server build ≠ this page's build, hard reload
 * 3) SKIP_WAITING + controllerchange → reload
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    let refreshing = false;
    function hardReload() {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    }

    async function checkServerBuild() {
      try {
        const response = await fetch(`/api/build?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const data = (await response.json()) as { build?: string };
        const serverBuild = String(data.build || "").trim();
        if (serverBuild && CLIENT_BUILD && serverBuild !== CLIENT_BUILD) {
          hardReload();
        }
      } catch {
        /* offline — ignore */
      }
    }

    if (!("serviceWorker" in navigator)) {
      void checkServerBuild();
      const interval = window.setInterval(() => void checkServerBuild(), 20_000);
      const onVisible = () => {
        if (document.visibilityState === "visible") void checkServerBuild();
      };
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("focus", () => void checkServerBuild());
      return () => {
        window.clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisible);
      };
    }

    function onControllerChange() {
      hardReload();
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    async function registerAndWatch() {
      try {
        // Clear legacy /sw.js registrations once; keep a single /pwa-sw.js worker.
        const existing = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          existing.map(async (reg) => {
            const script =
              reg.active?.scriptURL ||
              reg.waiting?.scriptURL ||
              reg.installing?.scriptURL ||
              "";
            if (script.includes("/sw.js") && !script.includes("pwa-sw")) {
              await reg.unregister().catch(() => undefined);
            }
          }),
        );

        const registration = await navigator.serviceWorker.register(SW_URL, {
          scope: "/",
          updateViaCache: "none",
        });

        const activateWaiting = () => {
          const worker = registration.waiting;
          if (!worker) return;
          worker.postMessage("SKIP_WAITING");
        };

        activateWaiting();

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") {
              activateWaiting();
              if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
              else installing.postMessage("SKIP_WAITING");
            }
          });
        });

        const check = () => {
          void registration.update().then(() => activateWaiting()).catch(() => undefined);
          void checkServerBuild();
        };

        check();
        const interval = window.setInterval(check, 15_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") check();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", check);
        window.addEventListener("online", check);
        window.addEventListener("pageshow", check);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", check);
          window.removeEventListener("online", check);
          window.removeEventListener("pageshow", check);
        };
      } catch {
        void checkServerBuild();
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
