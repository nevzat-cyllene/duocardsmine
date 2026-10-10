"use client";

import { useEffect, useState } from "react";

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Stable URL (no query) — c903d98. Query-string SW installs on desktop and fails on Android. */
const SW_URL = "/pwa-sw.js";
const DISMISS_KEY = "cyllene-install-banner-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __cylleneBip?: BeforeInstallPromptEvent | null;
  }
}

/**
 * c903d98 install stack: stable /pwa-sw.js, start_url /login, reload only on a
 * real update. A controllerchange reload on first claim wipes Android's prompt.
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // #region agent log
    const dbg = (hypothesisId: string, message: string, data: Record<string, unknown> = {}) => {
      fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
        body: JSON.stringify({
          sessionId: "7474a2",
          runId: "install-3",
          hypothesisId,
          location: "pwa-updater.tsx",
          message,
          data,
          timestamp: Date.now(),
        }),
      }).catch(() => {});
    };
    // #endregion

    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* ignore */
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    // #region agent log
    dbg("B", "PwaUpdater mount", {
      standalone,
      href: window.location.href,
      sw: "serviceWorker" in navigator,
      ua: navigator.userAgent.slice(0, 80),
    });
    // #endregion
    if (standalone) {
      setInstalled(true);
      return;
    }

    let refreshing = false;
    function hardReload() {
      if (refreshing) return;
      if (sessionStorage.getItem("pwa-reloaded") === "1") return;
      refreshing = true;
      sessionStorage.setItem("pwa-reloaded", "1");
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
          sessionStorage.removeItem("pwa-reloaded");
          hardReload();
        }
      } catch {
        /* offline */
      }
    }

    function onBip(event: Event) {
      event.preventDefault();
      const bip = event as BeforeInstallPromptEvent;
      window.__cylleneBip = bip;
      setInstallEvent(bip);
      // #region agent log
      dbg("A", "beforeinstallprompt captured", {});
      // #endregion
    }
    function onInstalled() {
      setInstalled(true);
      setInstallEvent(null);
      window.__cylleneBip = null;
    }
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);

    if (!("serviceWorker" in navigator)) {
      void checkServerBuild();
      const interval = window.setInterval(() => void checkServerBuild(), 20_000);
      return () => {
        window.clearInterval(interval);
        window.removeEventListener("beforeinstallprompt", onBip);
        window.removeEventListener("appinstalled", onInstalled);
      };
    }

    function onControllerChange() {
      if (sessionStorage.getItem("pwa-pending-reload") === "1") {
        sessionStorage.removeItem("pwa-pending-reload");
        hardReload();
      }
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    async function registerAndWatch() {
      try {
        const existing = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          existing.map(async (reg) => {
            const script =
              reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
            if (
              script.includes("/sw.js") ||
              script.includes("/api/pwa-sw") ||
              (script.includes("/pwa-sw.js") && script.includes("?"))
            ) {
              await reg.unregister().catch(() => undefined);
            }
          }),
        );

        const registration = await navigator.serviceWorker.register(SW_URL, {
          scope: "/",
          updateViaCache: "none",
        });
        // #region agent log
        dbg("D", "SW register ok", {
          scope: registration.scope,
          script: SW_URL,
          controller: navigator.serviceWorker.controller?.scriptURL || null,
        });
        // #endregion

        const activateWaiting = () => {
          if (registration.waiting) {
            sessionStorage.setItem("pwa-pending-reload", "1");
            registration.waiting.postMessage("SKIP_WAITING");
          }
        };
        activateWaiting();

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && registration.waiting) {
              activateWaiting();
            }
          });
        });

        const check = () => {
          void registration.update().then(() => activateWaiting()).catch(() => undefined);
          void checkServerBuild();
        };
        check();
        const interval = window.setInterval(check, 20_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") check();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", check);
        window.addEventListener("online", check);
        window.setTimeout(() => sessionStorage.removeItem("pwa-reloaded"), 4000);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", check);
          window.removeEventListener("online", check);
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
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
      cleanup?.();
    };
  }, []);

  if (installed || dismissed) return null;

  // #region agent log
  fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
    body: JSON.stringify({
      sessionId: "7474a2",
      runId: "post-fix",
      hypothesisId: "F",
      location: "pwa-updater.tsx:sheet",
      message: "install sheet visible",
      data: { hasBip: Boolean(installEvent), build: CLIENT_BUILD.slice(0, 7) },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  const iosHint =
    typeof navigator !== "undefined" &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100000] flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button
        type="button"
        className="pointer-events-auto rounded-full bg-[#1565C0] px-5 py-3 text-[15px] font-bold text-white shadow-[0_8px_24px_rgba(21,101,192,0.35)] transition active:scale-[.98]"
        onClick={() => {
          const event = installEvent || window.__cylleneBip || null;
          if (!event) {
            window.alert(
              iosHint
                ? "Safari: Paylaş → Ana Ekrana Ekle"
                : "Chrome menüsü (⋮) → Uygulamayı yükle / Install app",
            );
            return;
          }
          void (async () => {
            await event.prompt();
            const choice = await event.userChoice;
            if (choice.outcome === "accepted") setInstalled(true);
            setInstallEvent(null);
            window.__cylleneBip = null;
          })();
        }}
      >
        Uygulamayı yükle
      </button>
    </div>
  );
}
