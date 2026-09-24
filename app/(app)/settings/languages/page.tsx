"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useLanguage, type AppLanguage, type UiLanguage } from "@/components/language-provider";

const OPTIONS: Array<{ code: AppLanguage; label: string; flag: string }> = [
  { code: "tr", label: "Türkçe", flag: "🇹🇷" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "de", label: "Deutsch", flag: "🇩🇪" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
];

export default function LanguageSettingsPage() {
  const router = useRouter();
  const { language, uiLanguage, nativeLanguage, targetLanguage, saveLanguages } = useLanguage();
  const tr = language === "tr";
  const [ui, setUi] = useState<UiLanguage>(uiLanguage);
  const [native, setNative] = useState<AppLanguage>(nativeLanguage);
  const [target, setTarget] = useState<AppLanguage>(targetLanguage);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    await saveLanguages({ uiLanguage: ui, nativeLanguage: native, targetLanguage: target });
    setSaving(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md space-y-5 pb-8">
      <header className="flex items-center gap-2">
        <Link href="/" aria-label="Geri" className="text-muted"><ChevronLeft size={24} /></Link>
        <h1 className="text-xl font-bold">{tr ? "Dil ayarları" : "Language settings"}</h1>
      </header>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{tr ? "Arayüz dili" : "App language"}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {([{ code: "tr" as UiLanguage, label: "Türkçe" }, { code: "en" as UiLanguage, label: "English" }]).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setUi(item.code)}
              className={`rounded-xl border px-3 py-3 text-sm font-medium ${ui === item.code ? "border-accent bg-accent/10 text-accent" : "border-border"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{tr ? "Ana dilin (native)" : "Your native language"}</h2>
        <div className="mt-3 space-y-2">
          {OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setNative(item.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${native === item.code ? "border-accent bg-accent/10" : "border-border"}`}
            >
              <span className="text-lg">{item.flag}</span>
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{tr ? "Hedef dil (öğrendiğin)" : "Target language"}</h2>
        <div className="mt-3 space-y-2">
          {OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setTarget(item.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${target === item.code ? "border-accent bg-accent/10" : "border-border"}`}
            >
              <span className="text-lg">{item.flag}</span>
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      <button type="button" disabled={saving} onClick={() => void save()} className="duo-btn">
        {saving ? (tr ? "KAYDEDİLİYOR…" : "SAVING…") : (tr ? "KAYDET" : "SAVE")}
      </button>
    </div>
  );
}
