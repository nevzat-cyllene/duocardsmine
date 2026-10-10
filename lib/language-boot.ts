export type UiLanguage = "tr" | "en" | "ku";
export type AppLanguage = "tr" | "en" | "de" | "es" | "fr" | "ku";

export const UI_KEY = "wordnest-ui-language";
export const UI_MANUAL_KEY = "wordnest-ui-language-manual";
export const NATIVE_KEY = "wordnest-native-language";
export const TARGET_KEY = "wordnest-target-language";

export const COOKIE_UI = "wn_ui";
export const COOKIE_NATIVE = "wn_native";
export const COOKIE_TARGET = "wn_target";

export type LanguageBoot = {
  uiLanguage: UiLanguage;
  nativeLanguage: AppLanguage;
  targetLanguage: AppLanguage;
};

declare global {
  interface Window {
    __WN_LANG__?: Partial<LanguageBoot> & {
      ui?: string;
      native?: string;
      target?: string;
    };
  }
}

export function isUiLanguage(value: string | null | undefined): value is UiLanguage {
  return value === "en" || value === "tr" || value === "ku";
}

export function isAppLanguage(value: string | null | undefined): value is AppLanguage {
  return (
    value === "tr"
    || value === "en"
    || value === "de"
    || value === "es"
    || value === "fr"
    || value === "ku"
  );
}

export function parseUiLanguage(value: string | null | undefined, fallback: UiLanguage = "en"): UiLanguage {
  return isUiLanguage(value) ? value : fallback;
}

export function parseAppLanguage(value: string | null | undefined, fallback: AppLanguage): AppLanguage {
  return isAppLanguage(value) ? value : fallback;
}

export function writeLangCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)};path=/;max-age=31536000;SameSite=Lax`;
}

/** Blocking head script: localStorage → cookies + window.__WN_LANG__ before React. */
export const LANGUAGE_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(TARGET_KEY)});var n=localStorage.getItem(${JSON.stringify(NATIVE_KEY)});var u=localStorage.getItem(${JSON.stringify(UI_KEY)});var max=";path=/;max-age=31536000;SameSite=Lax";if(t){document.cookie=${JSON.stringify(COOKIE_TARGET)}+"="+encodeURIComponent(t)+max;}if(n){document.cookie=${JSON.stringify(COOKIE_NATIVE)}+"="+encodeURIComponent(n)+max;}if(u){document.cookie=${JSON.stringify(COOKIE_UI)}+"="+encodeURIComponent(u)+max;document.documentElement.lang=u==="ku"?"ku":u;}window.__WN_LANG__={target:t||undefined,native:n||undefined,ui:u||undefined,targetLanguage:t||undefined,nativeLanguage:n||undefined,uiLanguage:u||undefined};}catch(e){}})();`;
