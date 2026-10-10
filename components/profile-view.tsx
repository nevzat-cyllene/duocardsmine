"use client";

import { useEffect, useState } from "react";
import { Download, MessageCircleHeart, Settings2, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { useLanguage } from "@/components/language-provider";
import { AppLogo } from "@/components/app-logo";
import { SupportSheet } from "@/components/support-sheet";
import { useSaveToast } from "@/components/save-toast";
import { createClient } from "@/lib/supabase/browser";
import { resolvePlan } from "@/lib/premium";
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

type ProfileData = {
  email: string | null;
  plan: string | null;
  nativeLanguage: string | null;
  targetLanguage: string | null;
  cefrLevel: string | null;
};

export function ProfileView({ profile: initial = null }: { profile?: ProfileData | null }) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { flash } = useSaveToast();
  const [canInstall, setCanInstall] = useState(false);
  const [isApp, setIsApp] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const clientBuild = (
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_PUBLIC_BUILD_ID ||
    "dev"
  ).slice(0, 7);
  const [serverBuild, setServerBuild] = useState<string>("…");
  const [profile, setProfile] = useState<ProfileData>(
    initial || {
      email: null,
      plan: null,
      nativeLanguage,
      targetLanguage,
      cefrLevel: "B1",
    },
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/build?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const data = (await response.json()) as { build?: string };
        const srv = String(data.build || "").slice(0, 7);
        if (!cancelled) setServerBuild(srv || "?");
        // #region agent log
        fetch("/api/debug-pwa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: "7474a2",
            runId: "profile-build",
            hypothesisId: "L",
            location: "profile-view.tsx",
            message: "profile-build-probe",
            data: {
              clientBuild,
              serverBuild: data.build,
              mismatch: Boolean(srv && clientBuild !== "dev" && srv !== clientBuild),
              displayMode: window.matchMedia("(display-mode: standalone)").matches
                ? "standalone"
                : "browser",
            },
            timestamp: Date.now(),
          }),
          keepalive: true,
        }).catch(() => undefined);
        // #endregion
      } catch {
        if (!cancelled) setServerBuild("?");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientBuild]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsApp(standalone);
    const sync = () => setCanInstall(Boolean(window.__cylleneBip) && !standalone);
    const onBip = (event: Event) => {
      event.preventDefault();
      window.__cylleneBip = event as BeforeInstallPromptEvent;
      sync();
    };
    sync();
    window.addEventListener("beforeinstallprompt", onBip);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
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
        setProfile({
          email: user.email ?? null,
          plan,
          nativeLanguage: data?.native_language ?? nativeLanguage,
          targetLanguage: data?.target_language ?? targetLanguage,
          cefrLevel: data?.cefr_level ?? "B1",
        });

        // Don't block UI — sync lifetime premium in the background.
        if (plan === "PREMIUM" && data?.plan !== "PREMIUM") {
          void supabase
            .from("profiles")
            .update({ plan: "PREMIUM", updated_at: new Date().toISOString() })
            .eq("id", user.id);
        }
      } catch {
        /* keep optimistic language defaults */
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
            <p className="truncate font-semibold">
              {profile.email ?? t(language, "loading")}
            </p>
            <p className="text-sm text-muted">
              {profile.plan ?? "—"} {t(language, "planDot")}{" "}
              {(profile.targetLanguage ?? targetLanguage ?? "EN").toUpperCase()}{" "}
              {t(language, "inProgress")}
            </p>
            <p className="mt-1 text-[12px] text-[#9AA3AD]">
              {(profile.plan || "").toUpperCase() === "PREMIUM"
                ? t(language, "profilePremiumHint")
                : t(language, "profileFreeHint")}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#1565C0]">
              app {clientBuild} · srv {serverBuild} · ok
            </p>
          </div>
        </div>
      </div>
      {serverBuild !== "…" &&
      serverBuild !== "?" &&
      clientBuild !== "dev" &&
      serverBuild !== clientBuild ? (
        <button
          type="button"
          className="duo-btn"
          onClick={() => {
            void (async () => {
              try {
                if ("caches" in window) {
                  const keys = await caches.keys();
                  await Promise.all(keys.map((k) => caches.delete(k)));
                }
              } catch {
                /* ignore */
              }
              window.location.reload();
            })();
          }}
        >
          {t(language, "pwaUpdateNow")}
        </button>
      ) : null}
      <div className="space-y-2">
        {!isApp ? (
          <button
            type="button"
            className="app-card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]"
            onClick={() => {
              void (async () => {
                const bip = window.__cylleneBip as BeforeInstallPromptEvent | null | undefined;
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
