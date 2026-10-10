"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Query-busted like the last installable deploy (2d3bf48 / 6cec3bd). */
const SW_URL = `/pwa-sw.js?v=${encodeURIComponent(BUILD_ID)}`;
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
 * Installable SW + top banner.
 * NEVER preventDefault on beforeinstallprompt — Chrome's ⋮ Install menu needs that event.
 */
export function PwaUpdater() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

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
    });
    // #endregion
    if (standalone) {
      setInstalled(true);
      return;
    }

    function onBip(event: Event) {
      // Do NOT preventDefault — native ⋮ Install must stay available.
      window.__cylleneBip = event as BeforeInstallPromptEvent;
      setInstallEvent(event as BeforeInstallPromptEvent);
      // #region agent log
      dbg("A", "beforeinstallprompt (no preventDefault)", {});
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

    let refreshing = false;
    function onControllerChange() {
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
        // #region agent log
        dbg("D", "SW register ok", {
          scope: registration.scope,
          controller: navigator.serviceWorker.controller?.scriptURL || null,
        });
        // #endregion

        const nudgeWaiting = () => {
          if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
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
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
      cleanup?.();
    };
  }, []);

  if (installed || dismissed) return null;

  const iosHint =
    typeof navigator !== "undefined" &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-2xl bg-[#1565C0] px-3 py-2.5 text-white shadow-[0_8px_28px_rgba(21,101,192,0.35)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Download size={18} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold leading-4">Uygulamayı yükle</p>
          <p className="mt-0.5 text-[11px] leading-4 text-white/85">
            {iosHint
              ? "Paylaş → Ana Ekrana Ekle"
              : installEvent
                ? "Ana ekrana ekle — veya ⋮ menüden Yükle"
                : "Chrome ⋮ → Uygulamayı yükle / Install app"}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#1565C0] transition active:scale-95 disabled:opacity-60"
          onClick={() => {
            void (async () => {
              const event = installEvent || window.__cylleneBip || null;
              if (!event) {
                window.alert(
                  iosHint
                    ? "Safari: Paylaş (kare+ok) → Ana Ekrana Ekle"
                    : "Chrome menüsü (⋮) → Uygulamayı yükle / Install app",
                );
                return;
              }
              setBusy(true);
              try {
                await event.prompt();
                const choice = await event.userChoice;
                if (choice.outcome === "accepted") setInstalled(true);
              } finally {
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
