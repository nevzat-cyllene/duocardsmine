"use client";

import { useEffect } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Same pattern as the last known-installable deploy (6cec3bd). */
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;

/**
 * Installable SW registration (query-busted) + soft /api/build refresh.
 * Do not call preventDefault on beforeinstallprompt — Chrome needs its native install UI.
 * First controller activation does NOT reload (avoids cold-start Application error).
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let refreshing = false;
    // First time a SW takes control: stay put so install stays available / no race.
    let hadController = Boolean(navigator.serviceWorker.controller);

    function onControllerChange() {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    async function checkServerBuild() {
      try {
        const response = await fetch(`/api/build?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const data = (await response.json()) as { build?: string };
        const serverBuild = String(data.build || "").trim();
        if (serverBuild && BUILD_ID && serverBuild !== BUILD_ID && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      } catch {
        /* offline */
      }
    }

    async function registerAndWatch() {
      try {
        // Drop stale registrations (old /sw.js, previous pwa-sw.js without current ?v=).
        const existing = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          existing.map(async (reg) => {
            const script =
              reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
            if (!script.includes(`v=${encodeURIComponent(BUILD_ID)}`)) {
              await reg.unregister().catch(() => undefined);
            }
          }),
        );

        const registration = await navigator.serviceWorker.register(SW_URL, {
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
              if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
              else installing.postMessage("SKIP_WAITING");
            }
          });
        });

        const check = () => {
          void registration.update().then(() => nudgeWaiting()).catch(() => undefined);
          void checkServerBuild();
        };

        check();
        const interval = window.setInterval(check, 30_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") check();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", check);
        window.addEventListener("online", check);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", check);
          window.removeEventListener("online", check);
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
