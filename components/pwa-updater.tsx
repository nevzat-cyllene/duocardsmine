"use client";

import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __cylleneBip?: BeforeInstallPromptEvent | null;
  }
}

/** Stable URL (no query) — Chrome matches SW scope to start_url. */
const SW_URL = "/pwa-sw.js";
const SW_BOOT_KEY = "cyllene-sw-boot-reload";
/** One-shot: drop broken UTF-8-BOM service workers that blocked install. */
const SW_BOM_FIX_KEY = "cyllene-sw-bom-fix-v20";

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function readDeferred(): BeforeInstallPromptEvent | null {
  if (typeof window === "undefined") return null;
  return window.__cylleneBip || null;
}

/**
 * Installable PWA:
 * 1) Register stable /pwa-sw.js
 * 2) One-time reload when SW first takes control (BIP needs a controlled page)
 * 3) Show “Uygulamayı yükle” when beforeinstallprompt is available
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isStandalone()) {
      setInstalled(true);
      return;
    }

    const adopt = (event: BeforeInstallPromptEvent | null) => {
      if (!event) return;
      window.__cylleneBip = event;
      setInstallEvent(event);
    };

    adopt(readDeferred());

    function onBip(event: Event) {
      event.preventDefault();
      adopt(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setInstallEvent(null);
      window.__cylleneBip = null;
    }

    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);

    // Poll briefly — BIP sometimes lands after SW claims.
    const poll = window.setInterval(() => {
      const deferred = readDeferred();
      if (deferred) {
        adopt(deferred);
        window.clearInterval(poll);
      }
    }, 800);
    window.setTimeout(() => window.clearInterval(poll), 12_000);

    if (!("serviceWorker" in navigator)) {
      return () => {
        window.clearInterval(poll);
        window.removeEventListener("beforeinstallprompt", onBip);
        window.removeEventListener("appinstalled", onInstalled);
      };
    }

    let cancelled = false;

    async function register() {
      try {
        const existing = await navigator.serviceWorker.getRegistrations();
        const nukeBroken = !sessionStorage.getItem(SW_BOM_FIX_KEY);
        await Promise.all(
          existing.map(async (reg) => {
            const script =
              reg.active?.scriptURL ||
              reg.waiting?.scriptURL ||
              reg.installing?.scriptURL ||
              "";
            const legacy =
              script.includes("/api/pwa-sw") ||
              (script.includes("/pwa-sw.js") && script.includes("?")) ||
              (script.includes("/sw.js") && !script.includes("/pwa-sw.js"));
            // Force-clear once so browsers drop the BOM-corrupted worker.
            if (nukeBroken || legacy) {
              await reg.unregister().catch(() => undefined);
            }
          }),
        );
        if (nukeBroken) sessionStorage.setItem(SW_BOM_FIX_KEY, "1");

        if (cancelled) return;

        const registration = await navigator.serviceWorker.register(SW_URL, {
          scope: "/",
          updateViaCache: "none",
        });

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

        // First visit: SW must control the page before Chrome fires BIP.
        // Only reload once per tab session — avoids the old hard-reload race loop.
        if (!navigator.serviceWorker.controller && !sessionStorage.getItem(SW_BOOT_KEY)) {
          const onController = () => {
            sessionStorage.setItem(SW_BOOT_KEY, "1");
            window.location.reload();
          };
          navigator.serviceWorker.addEventListener("controllerchange", onController, {
            once: true,
          });
          // If claim is slow, still try after activate.
          window.setTimeout(() => {
            if (!navigator.serviceWorker.controller && !sessionStorage.getItem(SW_BOOT_KEY)) {
              registration.active?.postMessage("SKIP_WAITING");
            }
          }, 1500);
        }

        const softUpdate = () => {
          void registration.update().catch(() => undefined);
        };
        softUpdate();
        const interval = window.setInterval(softUpdate, 60_000);
        return () => window.clearInterval(interval);
      } catch (error) {
        console.error("SW register failed", error);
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
      window.clearInterval(poll);
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || !installEvent) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <button
        type="button"
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#1565C0] px-5 py-3 text-[14px] font-bold text-white shadow-lg transition active:scale-[.98]"
        onClick={() => {
          void (async () => {
            try {
              await installEvent.prompt();
              const choice = await installEvent.userChoice;
              if (choice.outcome === "accepted") setInstalled(true);
            } finally {
              setInstallEvent(null);
              window.__cylleneBip = null;
            }
          })();
        }}
      >
        Uygulamayı yükle
      </button>
    </div>
  );
}
