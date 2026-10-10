"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Stable URL (no query) so Chrome always matches SW scope to start_url. */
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
 * Registers installable SW + shows a top install banner when the app is not installed
 * and Chrome has fired beforeinstallprompt.
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* ignore */
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setInstalled(true);
      return;
    }

    const adopt = (event: BeforeInstallPromptEvent | null | undefined) => {
      if (!event) return;
      window.__cylleneBip = event;
      setInstallEvent(event);
    };

    adopt(window.__cylleneBip);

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

    const poll = window.setInterval(() => {
      if (window.__cylleneBip) adopt(window.__cylleneBip);
    }, 1000);
    window.setTimeout(() => window.clearInterval(poll), 15_000);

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

    if (!("serviceWorker" in navigator)) {
      void checkServerBuild();
      const interval = window.setInterval(() => void checkServerBuild(), 20_000);
      return () => {
        window.clearInterval(interval);
        window.clearInterval(poll);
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
              reg.active?.scriptURL ||
              reg.waiting?.scriptURL ||
              reg.installing?.scriptURL ||
              "";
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
      } catch (error) {
        console.error("SW register failed", error);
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
      window.clearInterval(poll);
      cleanup?.();
    };
  }, []);

  if (installed || dismissed || !installEvent) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl bg-[#1565C0] px-3 py-2.5 text-white shadow-[0_8px_28px_rgba(21,101,192,0.35)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Download size={18} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold leading-4">Uygulamayı yükle</p>
          <p className="mt-0.5 text-[11px] leading-4 text-white/85">
            Ana ekrana ekle — tarayıcı menüsüne gerek yok
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#1565C0] transition active:scale-95 disabled:opacity-60"
          onClick={() => {
            void (async () => {
              setBusy(true);
              try {
                await installEvent.prompt();
                const choice = await installEvent.userChoice;
                if (choice.outcome === "accepted") setInstalled(true);
              } finally {
                setInstallEvent(null);
                window.__cylleneBip = null;
                setBusy(false);
              }
            })();
          }}
        >
          Yükle
        </button>
        <button
          type="button"
          aria-label="Kapat"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/80 transition active:scale-90"
          onClick={() => {
            setDismissed(true);
            try {
              sessionStorage.setItem(DISMISS_KEY, "1");
            } catch {
              /* ignore */
            }
          }}
        >
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}
