"use client";

import { useEffect, useState } from "react";
import { Download, Settings2, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { useLanguage } from "@/components/language-provider";
import { AppLogo } from "@/components/app-logo";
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
  const tr = language === "tr";
  const [canInstall, setCanInstall] = useState(false);
  const [isApp, setIsApp] = useState(false);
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
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsApp(standalone);
    const sync = () => setCanInstall(Boolean(window.__cylleneBip) && !standalone);
    sync();
    window.addEventListener("beforeinstallprompt", sync);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.removeEventListener("beforeinstallprompt", sync);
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
        <h1 className="mt-1 text-3xl font-bold">{tr ? "Profil" : "Profile"}</h1>
      </header>
      <div className="app-card p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white ring-1 ring-[#E3E8EF]">
            <AppLogo size={48} />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {profile.email ?? (tr ? "Yükleniyor…" : "Loading…")}
            </p>
            <p className="text-sm text-muted">
              {profile.plan ?? "—"} {tr ? "plan ·" : "plan ·"}{" "}
              {(profile.targetLanguage ?? targetLanguage ?? "EN").toUpperCase()}{" "}
              {tr ? "öğreniliyor" : "in progress"}
            </p>
            <p className="mt-1 text-[12px] text-[#9AA3AD]">
              {(profile.plan || "").toUpperCase() === "PREMIUM"
                ? tr
                  ? "Sınırsız kart · ateş streak’i açık"
                  : "Unlimited cards · fire streak on"
                : tr
                  ? "Ücretsiz: Öğren’de aynı anda max 20 — Pratik’e geçince yenisi eklenir"
                  : "Free: max 20 in To Learn at once — add more after Practiced"}
            </p>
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
                if (!bip) {
                  flash(
                    tr
                      ? "Chrome menüsünden ‘Uygulamayı yükle / Install app’ seç. (iPhone: Paylaş → Ana Ekrana Ekle)"
                      : "Use Chrome menu → Install app. (iPhone: Share → Add to Home Screen)",
                  );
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
                  flash(tr ? "Yükleme başlatılamadı." : "Could not start install.");
                }
              })();
            }}
          >
            <Download className="text-[#1565C0]" size={20} />
            <div>
              <p className="font-medium">{tr ? "Uygulamayı yükle" : "Install app"}</p>
              <p className="text-sm text-muted">
                {canInstall
                  ? tr
                    ? "Ana ekrana kısayol — çevrimdışı hazır"
                    : "Home-screen shortcut — offline ready"
                  : tr
                    ? "Tarayıcıdan yükle / Ana Ekrana Ekle"
                    : "Install from browser / Add to Home Screen"}
              </p>
            </div>
          </button>
        ) : null}
        <div className="app-card flex items-center gap-3 p-4">
          <ShieldCheck className="text-accent" size={20} />
          <div>
            <p className="font-medium">{tr ? "Gizlilik öncelikli" : "Privacy first"}</p>
            <p className="text-sm text-muted">
              {tr ? "Kartların yalnızca hesabına ait." : "Your cards belong only to your account."}
            </p>
          </div>
        </div>
        <div className="app-card flex items-center gap-3 p-4">
          <Settings2 className="text-muted" size={20} />
          <div>
            <p className="font-medium">{tr ? "Öğrenme ayarları" : "Learning settings"}</p>
            <p className="text-sm text-muted">
              {tr ? "Ana dil" : "Native"}: {(profile.nativeLanguage ?? nativeLanguage ?? "TR").toUpperCase()} ·{" "}
              {tr ? "Seviye" : "Level"}: {profile.cefrLevel ?? "B1"}
            </p>
          </div>
        </div>
      </div>
      <LogoutButton />
    </div>
  );
}
