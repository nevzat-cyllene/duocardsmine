"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Crown, Download, MessageCircleHeart, Settings2, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { useLanguage } from "@/components/language-provider";
import { AppLogo } from "@/components/app-logo";
import { SupportSheet } from "@/components/support-sheet";
import { useSaveToast } from "@/components/save-toast";
import { createClient } from "@/lib/supabase/browser";
import { resolvePlan } from "@/lib/premium";
import {
  readProfileCache,
  writeProfileCache,
  type CachedProfile,
} from "@/lib/profile-cache";
import { t } from "@/lib/i18n";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __cylleneBip?: BeforeInstallPromptEvent | null;
  }
}

type ProfileData = CachedProfile;

function emptyProfile(
  nativeLanguage: string | null,
  targetLanguage: string | null,
): ProfileData {
  return {
    email: null,
    plan: null,
    nativeLanguage,
    targetLanguage,
    cefrLevel: "B1",
  };
}

export function ProfileView({ profile: initial = null }: { profile?: ProfileData | null }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { flash } = useSaveToast();
  const [canInstall, setCanInstall] = useState(false);
  const [isApp, setIsApp] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  // ProfileView only mounts on the client (AppShell tab). Seed from cache so
  // Account never flashes FREE → PREMIUM on the first paint.
  const [profile, setProfile] = useState<ProfileData>(() => {
    if (initial) return initial;
    const cached = readProfileCache();
    if (cached) return cached;
    return emptyProfile(nativeLanguage, targetLanguage);
  });

  const planKey = (profile.plan || "").toUpperCase();
  const isPremium = planKey === "PREMIUM";
  const isFree = planKey === "FREE";
  const planKnown = isPremium || isFree;

  useEffect(() => {
    if (initial) return;
    const cached = readProfileCache();
    if (cached) setProfile(cached);
  }, [initial]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const readStandalone = () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const sync = () => {
      const standalone = readStandalone();
      setIsApp(standalone);
      setCanInstall(Boolean(window.__cylleneBip) && !standalone);
    };
    const onBip = (event: Event) => {
      event.preventDefault();
      window.__cylleneBip = event as BeforeInstallPromptEvent;
      sync();
    };
    const onInstalled = () => {
      window.__cylleneBip = null;
      setIsApp(true);
      setCanInstall(false);
    };
    sync();
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("cyllene-bip", sync);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("pageshow", sync);
    // Catch BIP captured by the head script before this effect ran.
    const id = window.setInterval(sync, 600);
    window.setTimeout(sync, 0);
    window.setTimeout(sync, 400);
    window.setTimeout(sync, 1200);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("cyllene-bip", sync);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("pageshow", sync);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) {
          if (!cancelled) {
            setProfile((prev) => ({
              ...prev,
              email: null,
              plan: "FREE",
            }));
          }
          return;
        }

        const { data } = await supabase
          .from("profiles")
          .select("native_language,target_language,cefr_level,plan")
          .eq("id", user.id)
          .maybeSingle();

        if (cancelled) return;

        const plan = resolvePlan(user.email, data?.plan);
        const next: ProfileData = {
          email: user.email ?? null,
          plan,
          nativeLanguage: data?.native_language ?? nativeLanguage,
          targetLanguage: data?.target_language ?? targetLanguage,
          cefrLevel: data?.cefr_level ?? "B1",
        };
        setProfile(next);
        writeProfileCache(next);

        if (plan === "PREMIUM" && data?.plan !== "PREMIUM") {
          void supabase
            .from("profiles")
            .update({ plan: "PREMIUM", updated_at: new Date().toISOString() })
            .eq("id", user.id);
        }
      } catch {
        /* keep cache / defaults — never flip to FREE on a soft error */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nativeLanguage, targetLanguage]);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted">{t(language, "account")}</p>
        <h1 className="mt-1 text-3xl font-bold">{t(language, "profile")}</h1>
      </header>
      <div className="app-card p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white ring-1 ring-[#E3E8EF]">
            <AppLogo size={48} />
          </div>
          <div className="min-w-0">
            <p className="min-h-[1.25rem] truncate font-semibold">
              {profile.email ?? "\u00a0"}
            </p>
            <p className="text-sm text-muted">
              {planKnown ? profile.plan : "\u00a0"}
              {planKnown ? ` ${t(language, "planDot")} ` : ""}
              {(profile.targetLanguage ?? targetLanguage ?? "EN").toUpperCase()}{" "}
              {t(language, "inProgress")}
            </p>
            {planKnown ? (
              <p className="mt-1 text-[12px] text-[#9AA3AD]">
                {isPremium ? t(language, "profilePremiumHint") : t(language, "profileFreeHint")}
              </p>
            ) : (
              <p className="mt-1 min-h-[1rem] text-[12px] text-[#9AA3AD]">{"\u00a0"}</p>
            )}
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {!isApp ? (
          <button
            type="button"
            className="app-card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]"
            onClick={() => {
              void (async () => {
                const bip = window.__cylleneBip as BeforeInstallPromptEvent | null | undefined;
                if (!bip && "serviceWorker" in navigator) {
                  // One tap-driven controlled reload to capture beforeinstallprompt.
                  try {
                    await navigator.serviceWorker.ready;
                    const build =
                      document.querySelector('meta[name="cyllene-build"]')?.getAttribute("content") ||
                      "dev";
                    const tapKey = `pwa-install-tap:${build}`;
                    if (
                      navigator.serviceWorker.controller &&
                      sessionStorage.getItem(tapKey) !== "1"
                    ) {
                      sessionStorage.setItem(tapKey, "1");
                      window.location.reload();
                      return;
                    }
                  } catch {
                    /* fall through */
                  }
                  flash(t(language, "installHintManual"));
                  return;
                }
                if (!bip) {
                  flash(t(language, "installHintManual"));
                  return;
                }
                try {
                  await bip.prompt();
                  const choice = await bip.userChoice;
                  if (choice.outcome === "accepted") {
                    setIsApp(true);
                    setCanInstall(false);
                    window.__cylleneBip = null;
                  }
                } catch {
                  flash(t(language, "installFailed"));
                }
              })();
            }}
          >
            <Download className="text-[#1565C0]" size={20} />
            <div>
              <p className="font-medium">{t(language, "installApp")}</p>
              <p className="text-sm text-muted">
                {canInstall
                  ? t(language, "installShortcutReady")
                  : t(language, "installFromBrowser")}
              </p>
            </div>
          </button>
        ) : null}
        <div className="app-card flex items-center gap-3 p-4">
          <ShieldCheck className="text-accent" size={20} />
          <div>
            <p className="font-medium">{t(language, "privacyFirst")}</p>
            <p className="text-sm text-muted">
              {t(language, "privacyCardsHint")}
            </p>
          </div>
        </div>
        <div className="app-card flex items-center gap-3 p-4">
          <Settings2 className="text-muted" size={20} />
          <div>
            <p className="font-medium">{t(language, "learningSettings")}</p>
            <p className="text-sm text-muted">
              {t(language, "native")}: {(profile.nativeLanguage ?? nativeLanguage ?? "TR").toUpperCase()} ·{" "}
              {t(language, "level")}: {profile.cefrLevel ?? "B1"}
            </p>
          </div>
        </div>
        {/* Only show upgrade when we know the user is FREE — never while plan is loading. */}
        {isFree ? (
          <Link
            href="/premium"
            className="app-card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]"
          >
            <Crown className="text-[#1565C0]" size={20} />
            <div>
              <p className="font-medium">{t(language, "premiumGoCta")}</p>
              <p className="text-sm text-muted">{t(language, "premiumPaymentSoon")}</p>
            </div>
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => setSupportOpen(true)}
          className="app-card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]"
        >
          <MessageCircleHeart className="text-[#1565C0]" size={20} />
          <div>
            <p className="font-medium">{t(language, "supportOpenFromProfile")}</p>
            <p className="text-sm text-muted">{t(language, "supportOpenHint")}</p>
          </div>
        </button>
      </div>
      <LogoutButton />
      <SupportSheet open={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  );
}
