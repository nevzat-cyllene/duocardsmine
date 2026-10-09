"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { useLanguage, type AppLanguage, type UiLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";

const OPTIONS: Array<{ code: AppLanguage; labelTr: string; labelEn: string; flag: string }> = [
  { code: "tr", labelTr: "Türkçe", labelEn: "Turkish", flag: "🇹🇷" },
  { code: "en", labelTr: "İngilizce", labelEn: "English", flag: "🇺🇸" },
  { code: "de", labelTr: "Almanca", labelEn: "German", flag: "🇩🇪" },
  { code: "es", labelTr: "İspanyolca", labelEn: "Spanish", flag: "🇪🇸" },
  { code: "fr", labelTr: "Fransızca", labelEn: "French", flag: "🇫🇷" },
];

export default function LanguageSettingsPage() {
  const router = useRouter();
  const { flash } = useSaveToast();
  const { language, uiLanguage, nativeLanguage, targetLanguage, ready, setUiLanguage, saveLanguages } = useLanguage();
  const [ui, setUi] = useState<UiLanguage>(uiLanguage);
  const [native, setNative] = useState<AppLanguage>(nativeLanguage);
  const [target, setTarget] = useState<AppLanguage>(targetLanguage);
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!ready) return;
    setUi(uiLanguage);
    setNative(nativeLanguage);
    setTarget(targetLanguage);
  }, [ready, uiLanguage, nativeLanguage, targetLanguage]);

  useEffect(() => {
    router.prefetch("/");
  }, [router]);

  function pickUi(code: UiLanguage) {
    setUi(code);
    setUiLanguage(code);
  }

  function save() {
    if (saving || pending) return;
    setSaving(true);
    void saveLanguages({ uiLanguage: ui, nativeLanguage: native, targetLanguage: target });
    flash(t(language, "saved"));
    // Tiny beat so the toast is readable, then soft navigate (no refresh flash).
    window.setTimeout(() => {
      startTransition(() => {
        router.replace("/");
      });
      setSaving(false);
    }, 280);
  }

  const busy = saving || pending;

  return (
    <div className="mx-auto max-w-md space-y-5 pb-8">
      <header className="flex items-center gap-2">
        <Link href="/" aria-label={t(language, "back")} className="text-muted">
          <ChevronLeft size={24} />
        </Link>
        <h1 className="text-xl font-bold">{t(language, "languageSettingsTitle")}</h1>
      </header>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{t(language, "appLanguage")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {([{ code: "tr" as UiLanguage, label: "Türkçe" }, { code: "en" as UiLanguage, label: "English" }]).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => pickUi(item.code)}
              className={`rounded-xl border px-3 py-3 text-sm font-medium ${ui === item.code ? "border-accent bg-accent/10 text-accent" : "border-border"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{t(language, "yourNative")}</h2>
        <div className="mt-3 space-y-2">
          {OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setNative(item.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${native === item.code ? "border-accent bg-accent/10" : "border-border"}`}
            >
              <span className="text-lg">{item.flag}</span>
              <span className="font-medium">{language === "tr" ? item.labelTr : item.labelEn}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{t(language, "yourTarget")}</h2>
        <div className="mt-3 space-y-2">
          {OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setTarget(item.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${target === item.code ? "border-accent bg-accent/10" : "border-border"}`}
            >
              <span className="text-lg">{item.flag}</span>
              <span className="font-medium">{language === "tr" ? item.labelTr : item.labelEn}</span>
            </button>
          ))}
        </div>
      </section>

      <button type="button" onClick={save} disabled={busy} className="duo-btn disabled:opacity-70">
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <LoaderCircle size={16} className="animate-spin" />
            {t(language, "saving")}
          </span>
        ) : (
          t(language, "save")
        )}
      </button>
    </div>
  );
}
