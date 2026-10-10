"use client";

import { useEffect, useState } from "react";

const BUILD_ID =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

function isTrackable(id: string) {
  return Boolean(id) && id !== "dev" && !id.startsWith("local-");
}

/**
 * Blocks first paint briefly, compares client BUILD_ID to /api/build, and
 * hard-bounces through /api/pwa-refresh on mismatch. Runs whenever React mounts
 * so a frozen Android PWA cannot keep showing an old shell silently.
 */
export function PwaBuildGate() {
  const [msg, setMsg] = useState<string | null>("…");

  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), 4000);

    void (async () => {
      try {
        const response = await fetch(`/api/build?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: ac.signal,
        });
        if (!response.ok) throw new Error("build-http");
        const data = (await response.json()) as { build?: string };
        const serverBuild = String(data.build || "").trim();

        // #region agent log
        fetch("/api/debug-pwa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: "7474a2",
            runId: "pwa-gate",
            hypothesisId: "K",
            location: "pwa-build-gate.tsx",
            message: "gate-compare",
            data: {
              clientBuild: BUILD_ID,
              serverBuild,
              mismatch:
                isTrackable(BUILD_ID) &&
                isTrackable(serverBuild) &&
                serverBuild !== BUILD_ID,
              displayMode: window.matchMedia("(display-mode: standalone)").matches
                ? "standalone"
                : "browser",
            },
            timestamp: Date.now(),
          }),
          keepalive: true,
        }).catch(() => undefined);
        // #endregion

        if (
          isTrackable(BUILD_ID) &&
          isTrackable(serverBuild) &&
          serverBuild !== BUILD_ID
        ) {
          if (!cancelled) setMsg("Güncelleniyor…");
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
          } catch {
            /* ignore */
          }
          try {
            if ("caches" in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            }
          } catch {
            /* ignore */
          }
          try {
            sessionStorage.setItem("pwa-just-updated", "1");
          } catch {
            /* ignore */
          }
          const path = window.location.pathname + window.location.search;
          window.location.replace(
            `/api/pwa-refresh?to=${encodeURIComponent(path || "/login")}`,
          );
          return;
        }
      } catch {
        /* offline / timeout — open app */
      }
      window.clearTimeout(timer);
      if (!cancelled) setMsg(null);
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ac.abort();
    };
  }, []);

  if (!msg) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-[10000] flex justify-center px-3"
      role="status"
    >
      <div className="rounded-full bg-[#263238]/90 px-3 py-1.5 text-[12px] font-medium text-white">
        {msg}
      </div>
    </div>
  );
}
