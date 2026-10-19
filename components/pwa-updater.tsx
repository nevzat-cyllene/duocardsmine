"use client";

import { useEffect, useState } from "react";
import { deviceUiLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/** Stable SW URL — query-busted URLs can pin an old worker script in Chrome. */
const SW_URL = "/pwa-sw.js";
const FIRST_CLAIM_KEY = "pwa-first-claim-reload";
const INSTALL_READY_KEY = "pwa-install-ready-reload";
const RELOAD_GUARD_KEY = "pwa-update-reload-at";
const JUST_UPDATED_KEY = "pwa-just-updated";

function isTrackableBuild(id: string) {
  return Boolean(id) && id !== "dev" && !id.startsWith("local-");
}

function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function hasCapturedBip() {
  try {
    return Boolean((window as Window & { __cylleneBip?: unknown }).__cylleneBip);
  } catch {
    return false;
  }
}

/**
 * Keep the installed Android/desktop PWA on the latest Vercel deploy.
 * - Page polls /api/build
 * - Service worker also polls (works when page JS is frozen)
 * - On mismatch: clear Cache Storage + hard navigate (keep SW — unregister
 *   broke some Android WebAPK refresh paths)
 */
export function PwaUpdater() {
  const [showUpdated, setShowUpdated] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(JUST_UPDATED_KEY) === "1") {
        sessionStorage.removeItem(JUST_UPDATED_KEY);
        setShowUpdated(true);
        const timer = window.setTimeout(() => setShowUpdated(false), 3200);
        return () => window.clearTimeout(timer);
      }
    } catch {
      /* ignore */
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Build poll must run even if SW APIs are slow/unavailable.
    if (!("serviceWorker" in navigator)) {
      void (async () => {
        try {
          const response = await fetch(`/api/build?t=${Date.now()}`, {
            cache: "no-store",
            headers: { Accept: "application/json" },
          });
          if (!response.ok) return;
          const data = (await response.json()) as { build?: string };
          const serverBuild = String(data.build || "").trim();
          if (
            isTrackableBuild(BUILD_ID) &&
            isTrackableBuild(serverBuild) &&
            serverBuild !== BUILD_ID
          ) {
            const url = new URL(window.location.href);
            url.searchParams.set("_cc", String(Date.now()));
            window.location.replace(url.toString());
          }
        } catch {
          /* ignore */
        }
      })();
      return;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);
    const pageBootAt = Date.now();
    let refreshing = false;
    let cancelled = false;

    // #region agent log
    function dbg(
      hypothesisId: string,
      location: string,
      message: string,
      data: Record<string, unknown>,
    ) {
      const payload = {
        sessionId: "7474a2",
        runId: "pwa-client-navigate",
        hypothesisId,
        location,
        message,
        data: {
          ...data,
          clientBuild: BUILD_ID,
          hadController,
          displayMode: window.matchMedia("(display-mode: standalone)").matches
            ? "standalone"
            : "browser",
        },
        timestamp: Date.now(),
      };
      try {
        const prev = JSON.parse(localStorage.getItem("cyllene-pwa-dbg") || "[]") as unknown[];
        prev.push(payload);
        localStorage.setItem("cyllene-pwa-dbg", JSON.stringify(prev.slice(-40)));
      } catch {
        /* ignore */
      }
      fetch("/api/debug-pwa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => undefined);
    }
    // #endregion

    function guardAllowsReload(reason: string) {
      if (refreshing) {
        // #region agent log
        dbg("E", "pwa-updater.tsx:guard", "reload-skipped-refreshing", { reason });
        // #endregion
        return false;
      }
      try {
        const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
        if (last && Date.now() - last < 8_000) {
          // #region agent log
          dbg("E", "pwa-updater.tsx:guard", "reload-skipped-guard", {
            reason,
            sinceLastMs: Date.now() - last,
          });
          // #endregion
          return false;
        }
        sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      refreshing = true;
      return true;
    }

    function navigateFresh(reason: string) {
      // #region agent log
      dbg("B", "pwa-updater.tsx:navigateFresh", "navigating", { reason });
      // #endregion
      try {
        sessionStorage.setItem(JUST_UPDATED_KEY, "1");
      } catch {
        /* ignore */
      }
      // Same-URL reload() often keeps a stale document on Android WebAPK.
      // Cache-bust the URL so the navigation must hit the network.
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("_cc", String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    }

    /** Clear Cache Storage then cache-bust navigate. Never unregister — that breaks Install. */
    async function forceFreshShell(reason: string) {
      if (!guardAllowsReload(reason)) return;
      // #region agent log
      dbg("J", "pwa-updater.tsx:forceFreshShell", "clear-caches-bust-nav", { reason });
      // #endregion
      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
      } catch {
        /* ignore */
      }
      navigateFresh(reason);
    }

    let installReadyScheduled = false;

    /**
     * Chrome only fires beforeinstallprompt reliably on a navigation that is
     * already SW-controlled. First claim mid-session is too early — wait until
     * React is alive, then soft-reload once so Install works without a manual refresh.
     */
    function scheduleInstallReadyReload(reason: string) {
      if (installReadyScheduled || cancelled) return;
      if (isStandaloneDisplay()) return;
      const storageKey = `${INSTALL_READY_KEY}:${BUILD_ID}`;
      try {
        if (sessionStorage.getItem(storageKey) === "1") return;
        if (sessionStorage.getItem(FIRST_CLAIM_KEY) === "done") return;
      } catch {
        /* ignore */
      }
      installReadyScheduled = true;
      // #region agent log
      dbg("I", "pwa-updater.tsx:scheduleInstallReadyReload", "scheduled", { reason });
      // #endregion

      const attempt = () => {
        if (cancelled) return;
        if (isStandaloneDisplay() || hasCapturedBip()) {
          try {
            sessionStorage.setItem(FIRST_CLAIM_KEY, "done");
          } catch {
            /* ignore */
          }
          return;
        }
        if (!navigator.serviceWorker.controller) {
          window.setTimeout(attempt, 500);
          return;
        }
        // Too early → white screen / auth race. Wait for app paint + settle.
        const alive = Boolean((window as Window & { __cylleneAppAlive?: boolean }).__cylleneAppAlive);
        const settled = Date.now() - pageBootAt >= 4_500;
        if (!alive || !settled || document.visibilityState !== "visible") {
          window.setTimeout(attempt, 400);
          return;
        }
        try {
          sessionStorage.setItem(storageKey, "1");
          sessionStorage.setItem(FIRST_CLAIM_KEY, "done");
          sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        // #region agent log
        dbg("I", "pwa-updater.tsx:scheduleInstallReadyReload", "soft-reload", { reason });
        // #endregion
        // Soft reload only — keep SW + caches so BIP / installability stay intact.
        window.location.reload();
      };

      window.setTimeout(attempt, 2_800);
    }

    function hardReload(reason: string) {
      // Never bounce during cold open — that is the intermittent white-screen loop on phones.
      if (Date.now() - pageBootAt < 12_000) {
        // #region agent log
        dbg("E", "pwa-updater.tsx:hardReload", "deferred-cold-boot", { reason });
        // #endregion
        window.setTimeout(() => hardReload(reason), 12_000 - (Date.now() - pageBootAt) + 200);
        return;
      }
      // SW swap: plain reload so the tab stays controlled and Install (BIP) can fire.
      // Do NOT clear Cache Storage here — wiping icons/manifest mid-session breaks installability.
      if (reason === "first-claim" || reason === "controllerchange") {
        if (!guardAllowsReload(reason)) return;
        window.location.reload();
        return;
      }
      void forceFreshShell(reason);
    }

    function onControllerChange() {
      if (!hadController) {
        // #region agent log
        dbg("A", "pwa-updater.tsx:controllerchange", "first-claim-schedule-install-reload", {});
        // #endregion
        scheduleInstallReadyReload("first-claim");
        return;
      }
      // #region agent log
      dbg("A", "pwa-updater.tsx:controllerchange", "controller-replaced-reload", {});
      // #endregion
      hardReload("controllerchange");
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    function onSwMessage(event: MessageEvent) {
      const data = event.data;
      if (!data || data.type !== "CYLLENE_FORCE_REFRESH") return;
      // #region agent log
      dbg("H", "pwa-updater.tsx:sw-message", "force-refresh-from-sw", {
        serverBuild: data.serverBuild,
        swBuild: data.swBuild,
      });
      // #endregion
      hardReload("sw-probe");
    }
    navigator.serviceWorker.addEventListener("message", onSwMessage);

    async function checkServerBuild() {
      try {
        const response = await fetch(`/api/build?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) {
          // #region agent log
          dbg("D", "pwa-updater.tsx:checkServerBuild", "build-fetch-not-ok", {
            status: response.status,
          });
          // #endregion
          return;
        }
        const data = (await response.json()) as { build?: string };
        const serverBuild = String(data.build || "").trim();
        const clientOk = isTrackableBuild(BUILD_ID);
        const serverOk = isTrackableBuild(serverBuild);
        const mismatch = clientOk && serverOk && serverBuild !== BUILD_ID;
        // #region agent log
        dbg("C", "pwa-updater.tsx:checkServerBuild", "build-compare", {
          serverBuild,
          clientOk,
          serverOk,
          mismatch,
          swUrl: SW_URL,
        });
        // #endregion
        if (mismatch) {
          // #region agent log
          dbg("F", "pwa-updater.tsx:checkServerBuild", "mismatch-will-refresh", {
            serverBuild,
          });
          // #endregion
          hardReload("build-mismatch");
        }
      } catch (err) {
        // #region agent log
        dbg("D", "pwa-updater.tsx:checkServerBuild", "build-fetch-error", {
          error: err instanceof Error ? err.message : "unknown",
        });
        // #endregion
      }
    }

    async function register() {
      try {
        const existing = await navigator.serviceWorker.getRegistrations();
        // #region agent log
        dbg("A", "pwa-updater.tsx:register", "existing-registrations", {
          count: existing.length,
          scripts: existing.map(
            (reg) =>
              reg.active?.scriptURL ||
              reg.waiting?.scriptURL ||
              reg.installing?.scriptURL ||
              "",
          ),
        });
        // #endregion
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

        // #region agent log
        dbg("A", "pwa-updater.tsx:register", "registered", {
          scope: registration.scope,
          active: registration.active?.scriptURL || null,
          waiting: Boolean(registration.waiting),
        });
        // #endregion

        const nudgeWaiting = () => {
          if (registration.waiting) {
            registration.waiting.postMessage("SKIP_WAITING");
          }
          if (registration.active) {
            registration.active.postMessage("PROBE_DEPLOY");
          }
        };
        nudgeWaiting();

        registration.addEventListener("updatefound", () => {
          // #region agent log
          dbg("A", "pwa-updater.tsx:updatefound", "sw-updatefound", {});
          // #endregion
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") {
              if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
              else installing.postMessage("SKIP_WAITING");
            }
          });
        });

        // If claim already happened (or lands soon) without BIP, arm the install-ready reload.
        if (!hadController) {
          if (navigator.serviceWorker.controller) {
            scheduleInstallReadyReload("register-controlled");
          } else {
            let polls = 0;
            const poll = window.setInterval(() => {
              polls += 1;
              if (navigator.serviceWorker.controller) {
                window.clearInterval(poll);
                scheduleInstallReadyReload("register-poll-controller");
              } else if (polls >= 40 || cancelled) {
                window.clearInterval(poll);
              }
            }, 400);
          }
        }

        const softUpdate = () => {
          // #region agent log
          dbg("D", "pwa-updater.tsx:softUpdate", "soft-update-tick", {
            visibility: document.visibilityState,
          });
          // #endregion
          void registration.update().then(() => nudgeWaiting()).catch(() => undefined);
          void checkServerBuild();
        };
        // First soft check after UI is up; then calm polling (4s hammered phones awake).
        window.setTimeout(softUpdate, 8_000);
        const interval = window.setInterval(softUpdate, 45_000);

        const onVisible = () => {
          if (document.visibilityState === "visible") softUpdate();
        };
        const onPageShow = (event: PageTransitionEvent) => {
          // #region agent log
          dbg("G", "pwa-updater.tsx:pageshow", "pageshow", {
            persisted: Boolean(event.persisted),
          });
          // #endregion
          softUpdate();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", softUpdate);
        window.addEventListener("online", softUpdate);
        window.addEventListener("pageshow", onPageShow);

        return () => {
          window.clearInterval(interval);
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", softUpdate);
          window.removeEventListener("online", softUpdate);
          window.removeEventListener("pageshow", onPageShow);
        };
      } catch (err) {
        // #region agent log
        dbg("D", "pwa-updater.tsx:register", "register-failed", {
          error: err instanceof Error ? err.message : "unknown",
        });
        // #endregion
        void checkServerBuild();
        const interval = window.setInterval(() => void checkServerBuild(), 8_000);
        return () => window.clearInterval(interval);
      }
    }

    let cleanup: (() => void) | undefined;
    void register().then((fn) => {
      cleanup = fn;
    });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.removeEventListener("message", onSwMessage);
      cleanup?.();
    };
  }, []);

  if (!showUpdated) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[9999] flex justify-center px-4"
    >
      <div className="rounded-full bg-[#1565C0] px-4 py-2 text-[13px] font-semibold text-white shadow-lg">
        {t(deviceUiLanguage(), "pwaUpdated")}
      </div>
    </div>
  );
}
