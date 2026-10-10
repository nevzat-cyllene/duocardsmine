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

    // #region agent log
    function dbg(
      hypothesisId: string,
      location: string,
      message: string,
      data: Record<string, unknown>,
    ) {
      const payload = {
        sessionId: "7474a2",
        runId: "pwa-update-post",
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
        localStorage.setItem("cyllene-pwa-dbg", JSON.stringify(prev.slice(-20)));
      } catch {
        /* ignore */
      }
      try {
        const shortC = String(BUILD_ID).slice(0, 7);
        const shortS = String(data.serverBuild || "").slice(0, 7);
        if (shortS) {
          document.title = `cc ${shortC}/${shortS || "?"}`;
        }
      } catch {
        /* ignore */
      }
      fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Debug-Session-Id": "7474a2",
        },
        body: JSON.stringify(payload),
      }).catch(() => undefined);
    }
    // #endregion

    function hardReload(reason: string) {
      if (refreshing) {
        // #region agent log
        dbg("E", "pwa-updater.tsx:hardReload", "reload-skipped-refreshing", { reason });
        // #endregion
        return;
      }
      try {
        const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
        if (last && Date.now() - last < 8_000) {
          // #region agent log
          dbg("E", "pwa-updater.tsx:hardReload", "reload-skipped-guard", {
            reason,
            sinceLastMs: Date.now() - last,
          });
          // #endregion
          return;
        }
        sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      refreshing = true;
      // #region agent log
      dbg("B", "pwa-updater.tsx:hardReload", "hard-reload-firing", { reason });
      // #endregion
      // Cache-bust navigation so Android standalone cannot reuse a stale document.
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("_cc", String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    }

    function onControllerChange() {
      if (!hadController) {
        // Cold first claim only — needed for Install to appear.
        if (sessionStorage.getItem(FIRST_CLAIM_KEY) === "1") {
          // #region agent log
          dbg("E", "pwa-updater.tsx:controllerchange", "first-claim-already-done", {});
          // #endregion
          return;
        }
        sessionStorage.setItem(FIRST_CLAIM_KEY, "1");
        // #region agent log
        dbg("A", "pwa-updater.tsx:controllerchange", "first-claim-reload", {});
        // #endregion
        hardReload("first-claim");
        return;
      }
      // Existing controller replaced by a newer SW → load fresh shell/assets.
      // #region agent log
      dbg("A", "pwa-updater.tsx:controllerchange", "controller-replaced-reload", {});
      // #endregion
      hardReload("controllerchange");
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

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
          dbg("B", "pwa-updater.tsx:checkServerBuild", "mismatch-will-reload", {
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

    let cancelled = false;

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

        const softUpdate = () => {
          // #region agent log
          dbg("D", "pwa-updater.tsx:softUpdate", "soft-update-tick", {
            visibility: document.visibilityState,
          });
          // #endregion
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
      } catch (err) {
        // #region agent log
        dbg("D", "pwa-updater.tsx:register", "register-failed", {
          error: err instanceof Error ? err.message : "unknown",
        });
        // #endregion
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
