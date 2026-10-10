"use client";

import { useEffect } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Query-busted SW registration (installable pattern). */
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;
const FIRST_CLAIM_KEY = "pwa-first-claim-reload";
const RELOAD_GUARD_KEY = "pwa-update-reload-at";

function isTrackableBuild(id: string) {
  return Boolean(id) && id !== "dev" && !id.startsWith("local-");
}

/**
 * Installable SW only — Chrome's own Install / Android install UI.
 * Never preventDefault (that hid native Install).
 *
 * First open: page is not controlled yet, so Chrome won't offer Install.
 * After the new SW claims, reload once so the tab is controlled and Install appears.
 *
 * Later visits: poll /api/build + SW update checks; hard-reload when a new
 * deploy is live so the installed phone app picks up master updates.
 */
export function PwaUpdater() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    function hardReload() {
      if (refreshing) return;
      try {
        const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
        if (last && Date.now() - last < 8_000) return;
        sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      refreshing = true;
      window.location.reload();
    }

    function onControllerChange() {
      if (!hadController) {
        // Cold first claim only — needed for Install to appear.
        if (sessionStorage.getItem(FIRST_CLAIM_KEY) === "1") return;
        sessionStorage.setItem(FIRST_CLAIM_KEY, "1");
        hardReload();
        return;
      }
      // Existing controller replaced by a newer SW → load fresh shell/assets.
      hardReload();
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
        if (
          isTrackableBuild(serverBuild) &&
          isTrackableBuild(BUILD_ID) &&
          serverBuild !== BUILD_ID
        ) {
          hardReload();
        }
      } catch {
        /* offline / flaky network */
      }
    }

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

        const softUpdate = () => {
          void registration.update().then(() => nudgeWaiting()).catch(() => undefined);
          void checkServerBuild();
        };
        softUpdate();
        const interval = window.setInterval(softUpdate, 30_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") softUpdate();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", softUpdate);
        window.addEventListener("online", softUpdate);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", softUpdate);
          window.removeEventListener("online", softUpdate);
        };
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
