import type { AppLanguage, UiLanguage } from "@/components/language-provider";

export type AppLanguageCode = AppLanguage;

/** Display names for study languages, localized per UI language. */
export const APP_LANGUAGE_LABELS: Record<
  AppLanguage,
  { tr: string; en: string; ku: string; es: string; de: string; fr: string; flag: string }
> = {
  tr: {
    tr: "Türkçe",
    en: "Turkish",
    ku: "Tirkî",
    es: "Turco",
    de: "Türkisch",
    fr: "Turc",
    flag: "/flags/turkey.svg",
  },
  en: {
    tr: "İngilizce",
    en: "English",
    ku: "Îngilîzî",
    es: "Inglés",
    de: "Englisch",
    fr: "Anglais",
    flag: "/flags/usa.svg",
  },
  de: {
    tr: "Almanca",
    en: "German",
    ku: "Almanî",
    es: "Alemán",
    de: "Deutsch",
    fr: "Allemand",
    flag: "/flags/germany.svg",
  },
  es: {
    tr: "İspanyolca",
    en: "Spanish",
    ku: "Spanî",
    es: "Español",
    de: "Spanisch",
    fr: "Espagnol",
    flag: "/flags/spain.svg",
  },
  fr: {
    tr: "Fransızca",
    en: "French",
    ku: "Fransizî",
    es: "Francés",
    de: "Französisch",
    fr: "Français",
    flag: "/flags/france.svg",
  },
  ku: {
    tr: "Kürtçe",
    en: "Kurdish",
    ku: "Kurdî",
    es: "Kurdo",
    de: "Kurdisch",
    fr: "Kurde",
    // Kurdistan Regional Government flag (not a Unicode emoji).
    flag: "/flags/kurdistan.svg",
  },
};

export const UI_LANGUAGE_OPTIONS: Array<{ code: UiLanguage; label: string }> = [
  { code: "tr", label: "Türkçe" },
  { code: "en", label: "English" },
  { code: "ku", label: "Kurdî" },
  { code: "es", label: "Español" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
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
