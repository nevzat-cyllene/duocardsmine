"use client";

import { Settings2, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { useLanguage } from "@/components/language-provider";
import { AppLogo } from "@/components/app-logo";
import { t } from "@/lib/i18n";

type ProfileData = {
  email: string | null;
  plan: string | null;
  nativeLanguage: string | null;
  targetLanguage: string | null;
  cefrLevel: string | null;
};

export function ProfileView({ profile }: { profile: ProfileData }) {
  const { language } = useLanguage();
  const tr = language === "tr";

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
            <p className="truncate font-semibold">{profile.email ?? (tr ? "Oturum bulunamadı" : "Not signed in")}</p>
            <p className="text-sm text-muted">
              {profile.plan ?? "FREE"} {tr ? "plan ·" : "plan ·"} {(profile.targetLanguage ?? "EN").toUpperCase()} {tr ? "öğreniliyor" : "in progress"}
            </p>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        <div className="app-card flex items-center gap-3 p-4">
          <ShieldCheck className="text-accent" size={20} />
          <div>
            <p className="font-medium">{tr ? "Gizlilik öncelikli" : "Privacy first"}</p>
            <p className="text-sm text-muted">{tr ? "Kartların yalnızca hesabına ait." : "Your cards belong only to your account."}</p>
          </div>
        </div>
        <div className="app-card flex items-center gap-3 p-4">
          <Settings2 className="text-muted" size={20} />
          <div>
            <p className="font-medium">{tr ? "Öğrenme ayarları" : "Learning settings"}</p>
            <p className="text-sm text-muted">
              {tr ? "Ana dil" : "Native"}: {(profile.nativeLanguage ?? "TR").toUpperCase()} · {tr ? "Seviye" : "Level"}: {profile.cefrLevel ?? "B1"}
            </p>
          </div>
        </div>
      </div>
      <LogoutButton />
    </div>
  );
}
