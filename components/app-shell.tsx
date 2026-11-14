"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Gamepad2, Library, MessageSquare, UserRound } from "lucide-react";
import { HomeEntry } from "@/components/home-entry";
import { PracticeTab } from "@/components/practice-tab";
import { GamesTab } from "@/components/games-tab";
import { LibraryHub } from "@/components/library-hub";
import { ProfileView } from "@/components/profile-view";
import { LearnSkeleton, LearningSessionEntry } from "@/components/learning-session-entry";
import { TabShellPanel } from "@/components/tab-shell-panel";
import { PremiumHost } from "@/components/premium-host";
import { useLanguage } from "@/components/language-provider";
import { readHomeCache, writeHomeCache } from "@/lib/home-cache";
import type { HomePayload } from "@/lib/home-types";
import { isMainTabPath } from "@/lib/main-tab-routes";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";
import { warmProfileCache } from "@/lib/profile-cache";
import { t } from "@/lib/i18n";
import { stopSpeech } from "@/lib/speech";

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
  { href: "/games", key: "games" as const, lucide: Gamepad2 },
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
  // Learn's back button and the system back key update this before the
  // App Router finishes its round trip, so the deck hides immediately.
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  useEffect(() => {
    function showHome() {
      setPendingPath("/");
    }
    function onPop() {
      setPendingPath(window.location.pathname);
    }
    window.addEventListener("wordnest-show-home", showHome);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("wordnest-show-home", showHome);
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);
  const route = pendingPath ?? pathname;
  const isHome = route === "/";
  const onLearn = route.startsWith("/learn");
  const onMainTab = isMainTabPath(route);
  const hideNav =
    onLearn ||
    route.startsWith("/practice/") ||
    route.startsWith("/games/") ||
    route.startsWith("/cards/");

  const labels = {
    learning: t(language, "learning"),
    practice: t(language, "practice"),
    games: t(language, "games"),
    library: t(language, "library"),
    account: t(language, "account"),
  };

  useEffect(() => {
    router.prefetch("/");
    router.prefetch("/practice");
    router.prefetch("/games");
    router.prefetch("/library");
    router.prefetch("/profile");
    router.prefetch("/learn");
    router.prefetch("/cards/new");
    router.prefetch("/settings/languages");
    warmHomeCache();
    // Account plan must be ready before the first Profile tap (no FREE→PREMIUM flash).
    warmProfileCache();
  }, [router]);

  useEffect(() => {
    if (!isHome) warmHomeCache();
  }, [isHome]);

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    // Always stop audio on route settle — never let the previous page keep talking.
    stopSpeech();
    pathnameRef.current = pathname;
    return () => {
      stopSpeech();
    };
  }, [pathname]);

  const showSubRoute = !onMainTab;

  return (
    <div className={`min-h-screen bg-[#F5F7FA] ${hideNav ? "pb-4" : "pb-24"}`}>
      <TabShellPanel active={pathname === "/"}>
        <HomeEntry active={pathname === "/"} />
      </TabShellPanel>
      <TabShellPanel active={pathname === "/practice"}>
        <PracticeTab />
      </TabShellPanel>
      <TabShellPanel active={pathname === "/games"}>
        <GamesTab />
      </TabShellPanel>
      <TabShellPanel active={pathname === "/library"}>
        <LibraryHub />
      </TabShellPanel>
      <TabShellPanel active={pathname === "/profile"}>
        <ProfileView />
      </TabShellPanel>

      {/* Keep learn mounted after first open — Start Learning must not remount the deck. */}
      <TabShellPanel active={onLearn}>
        <Suspense fallback={<LearnSkeleton />}>
          <LearningSessionEntry shellActive={onLearn} />
        </Suspense>
      </TabShellPanel>

      {showSubRoute && !onLearn ? (
        <main className="app-page mx-auto min-h-screen w-full max-w-lg overflow-x-hidden px-3 py-3 sm:px-4">
          {children}
        </main>
      ) : null}

      <PremiumHost />

      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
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
                  onPointerDown={() => {
                    if (item.href === "/") warmHomeCache();
                    if (item.href === "/profile") warmProfileCache();
                  }}
                  onClick={() => {
                    if (item.href === "/") warmHomeCache();
                    if (item.href === "/profile") warmProfileCache();
                  }}
                  className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-1 text-[10px] font-medium tracking-wide ${active ? "text-nav-active" : "text-muted"}`}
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
