"use client";

import { useEffect, useState } from "react";

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Stable URL (no query) so Chrome always matches SW scope to start_url. */
const SW_URL = "/pwa-sw.js";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * Registers an installable SW + auto-refresh via /api/build.
 * Surfaces a native install button when Chrome fires beforeinstallprompt.
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) setInstalled(true);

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
      // Keep Chrome's menu install AND capture for in-app button.
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setInstallEvent(null);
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
      // Only reload once per intentional update (flag set by checkServerBuild / skipWaiting path).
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

        // Clear one-shot reload guard after a calm load so future updates can refresh.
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
      cleanup?.();
    };
  }, []);

  if (installed || !installEvent) return null;

  return (
    <div className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4 pointer-events-none">
      <button
        type="button"
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#1565C0] px-5 py-3 text-[14px] font-bold text-white shadow-lg transition active:scale-[.98]"
        onClick={() => {
          void (async () => {
            await installEvent.prompt();
            const choice = await installEvent.userChoice;
            if (choice.outcome === "accepted") setInstalled(true);
            setInstallEvent(null);
          })();
        }}
      >
        Uygulamayı yükle
      </button>
    </div>
  );
}
