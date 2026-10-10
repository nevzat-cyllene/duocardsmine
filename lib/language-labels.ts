import type { AppLanguage, UiLanguage } from "@/components/language-provider";

export type AppLanguageCode = AppLanguage;

/** Display names for study languages, localized per UI language. */
export const APP_LANGUAGE_LABELS: Record<
  AppLanguage,
  { tr: string; en: string; ku: string; flag: string }
> = {
  tr: { tr: "Türkçe", en: "Turkish", ku: "Tirkî", flag: "🇹🇷" },
  en: { tr: "İngilizce", en: "English", ku: "Îngilîzî", flag: "🇺🇸" },
  de: { tr: "Almanca", en: "German", ku: "Almanî", flag: "🇩🇪" },
  es: { tr: "İspanyolca", en: "Spanish", ku: "Spanî", flag: "🇪🇸" },
  fr: { tr: "Fransızca", en: "French", ku: "Fransizî", flag: "🇫🇷" },
  ku: {
    tr: "Kürtçe",
    en: "Kurdish",
    ku: "Kurdî",
    // Kurdistan Regional Government flag (not a Unicode emoji).
    flag: "/flags/kurdistan.svg",
  },
};

export const UI_LANGUAGE_OPTIONS: Array<{ code: UiLanguage; label: string }> = [
  { code: "tr", label: "Türkçe" },
  { code: "en", label: "English" },
  { code: "ku", label: "Kurdî" },
];

export function appLanguageLabel(code: AppLanguage, ui: UiLanguage): string {
  const row = APP_LANGUAGE_LABELS[code];
  return row[ui] || row.en;
}

/** English name for AI / API prompts. */
export function appLanguageEnglishName(code: AppLanguage): string {
  if (code === "ku") return "Kurdish (Kurmanji)";
  return APP_LANGUAGE_LABELS[code].en;
}
