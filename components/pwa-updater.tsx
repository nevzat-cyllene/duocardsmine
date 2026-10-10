"use client";

import { useEffect, useState } from "react";

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Stable URL — query-string SW + first-claim reload wipes Android's install event. */
const SW_URL = "/pwa-sw.js";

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
 * Keep the install button until the app is actually installed.
 * Do not reload on SW claim — that deletes beforeinstallprompt on Android.
 * Do not persist a dismiss flag — that made the button flash then vanish.
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // #region agent log
    const dbg = (hypothesisId: string, message: string, data: Record<string, unknown> = {}) => {
      fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
        body: JSON.stringify({
          sessionId: "7474a2",
          runId: "install-5",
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
      sessionStorage.removeItem("cyllene-install-banner-dismissed");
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
      hadBip: Boolean(window.__cylleneBip),
    });
    // #endregion
    if (standalone) {
      setInstalled(true);
      return;
    }

    if (window.__cylleneBip) setInstallEvent(window.__cylleneBip);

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
      return () => {
        window.removeEventListener("beforeinstallprompt", onBip);
        window.removeEventListener("appinstalled", onInstalled);
      };
    }

    async function registerQuietly() {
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
        dbg("D", "SW register ok (no reload)", {
          scope: registration.scope,
          controller: navigator.serviceWorker.controller?.scriptURL || null,
        });
        // #endregion

        if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && registration.waiting) {
              registration.waiting.postMessage("SKIP_WAITING");
            }
          });
        });
      } catch {
        /* ignore */
      }
    }

    void registerQuietly();

    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  // #region agent log
  fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "7474a2" },
    body: JSON.stringify({
      sessionId: "7474a2",
      runId: "post-fix",
      hypothesisId: "G",
      location: "pwa-updater.tsx:button",
      message: "install button visible",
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
          })();
        }}
      >
        Uygulamayı yükle
      </button>
    </div>
  );
}
