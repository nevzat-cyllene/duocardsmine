"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Library, MessageSquare, UserRound } from "lucide-react";
import { HomeEntry } from "@/components/home-entry";
import { PremiumHost } from "@/components/premium-host";
import { useLanguage } from "@/components/language-provider";
import { readHomeCache, writeHomeCache } from "@/lib/home-cache";
import type { HomePayload } from "@/lib/home-types";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";
import { t } from "@/lib/i18n";

const CLIENT_BUILD = (
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev"
).slice(0, 7);

function CardsIcon({ active }: { active: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="5" width="11" height="14" rx="2" stroke={active ? "#4CAF50" : "currentColor"} strokeWidth="1.8" fill={active ? "#4CAF50" : "none"} opacity={active ? 0.9 : 1} />
      <rect x="9" y="3" width="11" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" fill="white" />
    </svg>
  );
}

const items = [
  { href: "/", key: "learning" as const, Icon: CardsIcon },
  { href: "/practice", key: "practice" as const, lucide: MessageSquare },
  { href: "/library", key: "library" as const, lucide: Library },
  { href: "/profile", key: "account" as const, lucide: UserRound },
];

function warmHomeCache() {
  if (typeof window === "undefined") return;
  if (readHomeCache()) return;
  void fetch("/api/home", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return;
      const payload = (await response.json()) as HomePayload;
      writeHomeCache(payload);
      writeLearnCache(payload.learn);
      if (payload.practiceCards.length) writePracticeCache(payload.practiceCards);
    })
    .catch(() => undefined);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { language } = useLanguage();
  const [, startTransition] = useTransition();
  const [serverBuild, setServerBuild] = useState("…");
  const isHome = pathname === "/";
  // Full-screen sessions: learn deck, practice modes, card INFO chat (not /cards/new or edit).
  const hideNav =
    pathname.startsWith("/learn") ||
    pathname.startsWith("/practice/") ||
    /^\/cards\/[^/]+$/.test(pathname);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/build?t=${Date.now()}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { build?: string } | null) => {
        if (cancelled || !data?.build) return;
        const srv = String(data.build).slice(0, 7);
        setServerBuild(srv);
        if (
          CLIENT_BUILD !== "dev" &&
          !CLIENT_BUILD.startsWith("local-") &&
          srv &&
          srv !== CLIENT_BUILD
        ) {
          try {
            const url = new URL(window.location.href);
            url.searchParams.set("_cc", String(Date.now()));
            window.location.replace(url.toString());
          } catch {
            window.location.reload();
          }
          return;
        }
        // #region agent log
        fetch("/api/debug-pwa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: "7474a2",
            runId: "shell-build",
            hypothesisId: "M",
            location: "app-shell.tsx",
            message: "shell-build-probe",
            data: {
              clientBuild: CLIENT_BUILD,
              serverBuild: data.build,
              path: pathname,
              displayMode: window.matchMedia("(display-mode: standalone)").matches
                ? "standalone"
                : "browser",
            },
            timestamp: Date.now(),
          }),
          keepalive: true,
        }).catch(() => undefined);
        // #endregion
      })
      .catch(() => {
        if (!cancelled) setServerBuild("?");
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const labels = {
    learning: t(language, "learning"),
    practice: t(language, "practice"),
    library: t(language, "library"),
    account: t(language, "account"),
  };

  useEffect(() => {
    router.prefetch("/");
    router.prefetch("/practice");
    router.prefetch("/library");
    router.prefetch("/profile");
    router.prefetch("/learn");
    router.prefetch("/cards/new");
    router.prefetch("/settings/languages");
    warmHomeCache();
  }, [router]);

  useEffect(() => {
    if (!isHome) warmHomeCache();
  }, [isHome]);

  return (
    <div className={`min-h-screen bg-[#F5F7FA] ${hideNav ? "pb-4" : "pb-24"}`}>
      {/* Home stays mounted — visibility toggle (not display:none) avoids expensive reflow. */}
      <div
        className="app-page mx-auto min-h-screen w-full max-w-lg overflow-x-hidden px-3 py-3 sm:px-4"
        style={
          isHome
            ? undefined
            : {
                position: "fixed",
                inset: 0,
                opacity: 0,
                pointerEvents: "none",
                zIndex: -1,
                visibility: "hidden",
              }
        }
        aria-hidden={!isHome}
      >
        <HomeEntry active={isHome} />
      </div>

      {!isHome ? (
        <main className="app-page mx-auto min-h-screen w-full max-w-lg overflow-x-hidden px-3 py-3 sm:px-4">
          {children}
        </main>
      ) : null}

      <PremiumHost />

      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
          <p className="mx-auto mb-0.5 max-w-lg text-center font-mono text-[10px] text-[#90A4AE]">
            app {CLIENT_BUILD} · srv {serverBuild}
          </p>
          <div className="mx-auto flex max-w-lg items-center justify-between">
            {items.map((item) => {
              const active = item.href === "/" ? isHome : pathname.startsWith(item.href);
              const label = labels[item.key];
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  aria-label={label}
                  onClick={(event) => {
                    if (
                      event.defaultPrevented
                      || event.button !== 0
                      || event.metaKey
                      || event.ctrlKey
                      || event.shiftKey
                      || event.altKey
                    ) {
                      return;
                    }
                    if (item.href === pathname) return;
                    if (item.href === "/") warmHomeCache();
                    event.preventDefault();
                    startTransition(() => {
                      router.push(item.href);
                    });
                  }}
                  className={`relative flex min-w-[4.5rem] flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium tracking-wide ${active ? "text-nav-active" : "text-muted"}`}
                >
                  {item.key === "learning" && (
                    <span className="absolute right-3 top-0 h-1.5 w-1.5 rounded-full bg-[#00AEEF]" />
                  )}
                  {item.Icon ? (
                    <item.Icon active={active} />
                  ) : (
                    item.lucide && <item.lucide size={22} strokeWidth={active ? 2.4 : 1.8} />
                  )}
                  <span className={active ? "font-bold" : ""}>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
