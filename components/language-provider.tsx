"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  COOKIE_NATIVE,
  COOKIE_TARGET,
  COOKIE_UI,
  NATIVE_KEY,
  TARGET_KEY,
  UI_KEY,
  UI_MANUAL_KEY,
  isAppLanguage,
  isUiLanguage,
  parseAppLanguage,
  parseUiLanguage,
  writeLangCookie,
  type AppLanguage,
  type LanguageBoot,
  type UiLanguage,
} from "@/lib/language-boot";
import { clearHomeCache } from "@/lib/home-cache";
import { clearLearnCache } from "@/lib/learn-cache";
import { clearPracticeCache } from "@/lib/practice-cache";

export type { AppLanguage, UiLanguage };

type LanguageContextValue = {
  language: UiLanguage;
  uiLanguage: UiLanguage;
  nativeLanguage: AppLanguage;
  targetLanguage: AppLanguage;
  ready: boolean;
  setUiLanguage: (value: UiLanguage) => void;
  setNativeLanguage: (value: AppLanguage) => void;
  setTargetLanguage: (value: AppLanguage) => void;
  toggleLanguage: () => void;
  saveLanguages: (next: {
    uiLanguage?: UiLanguage;
    nativeLanguage?: AppLanguage;
    targetLanguage?: AppLanguage;
  }) => Promise<void>;
};

const LanguageContext = createContext<LanguageContextValue>({
  language: "en",
  uiLanguage: "en",
  nativeLanguage: "tr",
  targetLanguage: "en",
  ready: true,
  setUiLanguage: () => {},
  setNativeLanguage: () => {},
  setTargetLanguage: () => {},
  toggleLanguage: () => {},
  saveLanguages: async () => {},
});

const UI_CYCLE: UiLanguage[] = ["tr", "en", "ku", "es", "de", "fr"];

/**
 * Primary phone/browser language.
 * ku* → Kurdish, tr* → Turkish, es* → Spanish, de* → German, fr* → French, else English.
 */
export function deviceUiLanguage(): UiLanguage {
  if (typeof navigator === "undefined") return "en";
  const primary = String(navigator.language || "").toLowerCase();
  const base = primary.split("-")[0];
  if (base === "ku" || base === "kmr") return "ku";
  if (base === "tr") return "tr";
  if (base === "es") return "es";
  if (base === "de") return "de";
  if (base === "fr") return "fr";
  return "en";
}

function readStoredUi(fallback: UiLanguage): UiLanguage {
  if (typeof window === "undefined") return fallback;
  const boot = window.__WN_LANG__;
  const fromBoot = boot?.uiLanguage || boot?.ui;
  if (isUiLanguage(fromBoot)) return fromBoot;
  if (window.localStorage.getItem(UI_MANUAL_KEY) === "1") {
    const ui = window.localStorage.getItem(UI_KEY);
    if (isUiLanguage(ui)) return ui;
  }
  const stored = window.localStorage.getItem(UI_KEY);
  if (isUiLanguage(stored)) return stored;
  return fallback;
}

function readStoredApp(key: string, bootKey: "target" | "native", fallback: AppLanguage): AppLanguage {
  if (typeof window === "undefined") return fallback;
  const boot = window.__WN_LANG__;
  const fromBoot =
    bootKey === "target"
      ? boot?.targetLanguage || boot?.target
      : boot?.nativeLanguage || boot?.native;
  if (isAppLanguage(fromBoot)) return fromBoot;
  const stored = window.localStorage.getItem(key);
  if (isAppLanguage(stored)) return stored;
  return fallback;
}

/** Prefer boot script / localStorage on client; server cookies as fallback. Never invent EN over a saved KU. */
function initialBoot(server?: Partial<LanguageBoot>): LanguageBoot {
  const serverUi = parseUiLanguage(server?.uiLanguage, "en");
  const serverNative = parseAppLanguage(server?.nativeLanguage, "tr");
  const serverTarget = parseAppLanguage(server?.targetLanguage, "en");
  const onClient = typeof window !== "undefined";

  if (!onClient) {
    return {
      uiLanguage: serverUi,
      nativeLanguage: serverNative,
      targetLanguage: serverTarget,
    };
  }

  const result = {
    uiLanguage: readStoredUi(serverUi),
    nativeLanguage: readStoredApp(NATIVE_KEY, "native", serverNative),
    targetLanguage: readStoredApp(TARGET_KEY, "target", serverTarget),
  };
  return result;
}

export function LanguageProvider({
  children,
  initial,
}: {
  children: React.ReactNode;
  /** From cookies — same values the HTML was rendered with. */
  initial?: Partial<LanguageBoot>;
}) {
  const [boot] = useState(() => initialBoot(initial));
  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>(boot.uiLanguage);
  const [nativeLanguage, setNativeLanguageState] = useState<AppLanguage>(boot.nativeLanguage);
  const [targetLanguage, setTargetLanguageState] = useState<AppLanguage>(boot.targetLanguage);

  // SSR may hydrate with cookie default "en" while localStorage is "ku".
  // Re-apply stored langs before paint; only setState when values actually change
  // so the Kurdistan flag node is not remounted every refresh cycle.
  useLayoutEffect(() => {
    const next = initialBoot(initial);
    setUiLanguageState((prev) => (prev === next.uiLanguage ? prev : next.uiLanguage));
    setNativeLanguageState((prev) => (prev === next.nativeLanguage ? prev : next.nativeLanguage));
    setTargetLanguageState((prev) => (prev === next.targetLanguage ? prev : next.targetLanguage));
    writeLangCookie(COOKIE_UI, next.uiLanguage);
    writeLangCookie(COOKIE_NATIVE, next.nativeLanguage);
    writeLangCookie(COOKIE_TARGET, next.targetLanguage);
    document.documentElement.lang = next.uiLanguage === "ku" ? "ku" : next.uiLanguage;
  }, [initial?.uiLanguage, initial?.nativeLanguage, initial?.targetLanguage]);

  const setUiLanguage = useCallback((value: UiLanguage) => {
    setUiLanguageState(value);
    window.localStorage.setItem(UI_KEY, value);
    window.localStorage.setItem(UI_MANUAL_KEY, "1");
    writeLangCookie(COOKIE_UI, value);
    document.documentElement.lang = value === "ku" ? "ku" : value;
  }, []);

  const setNativeLanguage = useCallback((value: AppLanguage) => {
    setNativeLanguageState(value);
    window.localStorage.setItem(NATIVE_KEY, value);
    writeLangCookie(COOKIE_NATIVE, value);
  }, []);

  const setTargetLanguage = useCallback((value: AppLanguage) => {
    setTargetLanguageState(value);
    window.localStorage.setItem(TARGET_KEY, value);
    writeLangCookie(COOKIE_TARGET, value);
    // Study queues are language-scoped — drop stale EN/KU caches immediately.
    clearLearnCache();
    clearHomeCache();
    clearPracticeCache();
  }, []);

  const toggleLanguage = useCallback(() => {
    const idx = UI_CYCLE.indexOf(uiLanguage);
    setUiLanguage(UI_CYCLE[(idx + 1) % UI_CYCLE.length]);
  }, [setUiLanguage, uiLanguage]);

  const saveLanguages = useCallback(
    async (next: {
      uiLanguage?: UiLanguage;
      nativeLanguage?: AppLanguage;
      targetLanguage?: AppLanguage;
    }) => {
      const native = next.nativeLanguage ?? nativeLanguage;
      const target = next.targetLanguage ?? targetLanguage;
      if (next.uiLanguage) setUiLanguage(next.uiLanguage);
      if (next.nativeLanguage) setNativeLanguage(next.nativeLanguage);
      if (next.targetLanguage) setTargetLanguage(next.targetLanguage);
      clearLearnCache();
      clearHomeCache();
      clearPracticeCache();
      void fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          native_language: native,
          target_language: target,
        }),
      }).catch(() => undefined);
    },
    [nativeLanguage, setNativeLanguage, setTargetLanguage, setUiLanguage, targetLanguage],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: uiLanguage,
      uiLanguage,
      nativeLanguage,
      targetLanguage,
      ready: true,
      setUiLanguage,
      setNativeLanguage,
      setTargetLanguage,
      toggleLanguage,
      saveLanguages,
    }),
    [
      uiLanguage,
      nativeLanguage,
      targetLanguage,
      setUiLanguage,
      setNativeLanguage,
      setTargetLanguage,
      toggleLanguage,
      saveLanguages,
    ],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

// Re-export storage keys for any legacy imports.
export { UI_KEY, NATIVE_KEY, TARGET_KEY, UI_MANUAL_KEY };
