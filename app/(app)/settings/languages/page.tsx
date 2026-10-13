"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { useLanguage, type AppLanguage, type UiLanguage } from "@/components/language-provider";
import { LanguageFlag } from "@/components/language-flag";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import {
  APP_LANGUAGE_LABELS,
  UI_LANGUAGE_OPTIONS,
  appLanguageLabel,
} from "@/lib/language-labels";
import { isStudyLanguageComingSoon, isStudyLanguageReady } from "@/lib/study-language-support";

const APP_OPTIONS = (Object.keys(APP_LANGUAGE_LABELS) as AppLanguage[]).map((code) => ({
  code,
  flag: APP_LANGUAGE_LABELS[code].flag,
}));

export default function LanguageSettingsPage() {
  const router = useRouter();
  const { flash } = useSaveToast();
  const { language, uiLanguage, nativeLanguage, targetLanguage, setUiLanguage, saveLanguages } =
    useLanguage();
  const [ui, setUi] = useState<UiLanguage>(uiLanguage);
  const [native, setNative] = useState<AppLanguage>(nativeLanguage);
  const [target, setTarget] = useState<AppLanguage>(targetLanguage);
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setUi(uiLanguage);
    setNative(nativeLanguage);
    setTarget(targetLanguage);
  }, [uiLanguage, nativeLanguage, targetLanguage]);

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
    window.setTimeout(() => {
      startTransition(() => {
        router.replace("/");
      });
      setSaving(false);
    }, 280);
  }

  const busy = saving || pending;
  const targetSoon = isStudyLanguageComingSoon(target);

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
        <div className="mt-3 grid grid-cols-3 gap-2">
          {UI_LANGUAGE_OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => pickUi(item.code)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-sm font-medium ${
                ui === item.code ? "border-accent bg-accent/10 text-accent" : "border-border"
              }`}
            >
              <LanguageFlag
                flag={APP_LANGUAGE_LABELS[item.code as AppLanguage]?.flag || APP_LANGUAGE_LABELS.en.flag}
                alt={item.label}
                size={18}
              />
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{t(language, "yourNative")}</h2>
        <div className="mt-3 space-y-2">
          {APP_OPTIONS.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setNative(item.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${
                native === item.code ? "border-accent bg-accent/10" : "border-border"
              }`}
            >
              <LanguageFlag flag={item.flag} alt={appLanguageLabel(item.code, language)} size={18} />
              <span className="font-medium">{appLanguageLabel(item.code, language)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[16px] bg-white p-4 shadow-soft">
        <h2 className="text-sm font-semibold text-muted">{t(language, "yourTarget")}</h2>
        <div className="mt-3 space-y-2">
          {APP_OPTIONS.map((item) => {
            const soon = !isStudyLanguageReady(item.code);
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setTarget(item.code)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${
                  target === item.code ? "border-accent bg-accent/10" : "border-border"
                }`}
              >
                <LanguageFlag flag={item.flag} alt={appLanguageLabel(item.code, language)} size={18} />
                <span className="min-w-0 flex-1 font-medium">{appLanguageLabel(item.code, language)}</span>
                {soon ? (
                  <span className="shrink-0 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4338CA]">
                    {t(language, "studyLangSoonBadge")}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {targetSoon ? (
          <p className="mt-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-[12px] leading-5 text-[#64748B]">
            {t(language, "studyLangSoonHint")}
          </p>
        ) : null}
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
