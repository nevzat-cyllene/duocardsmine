"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UiLanguage = "tr" | "en" | "ku";
export type AppLanguage = "tr" | "en" | "de" | "es" | "fr" | "ku";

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
  ready: false,
  setUiLanguage: () => {},
  setNativeLanguage: () => {},
  setTargetLanguage: () => {},
  toggleLanguage: () => {},
  saveLanguages: async () => {},
});

const UI_KEY = "wordnest-ui-language";
const UI_MANUAL_KEY = "wordnest-ui-language-manual";
const NATIVE_KEY = "wordnest-native-language";
const TARGET_KEY = "wordnest-target-language";

const UI_CYCLE: UiLanguage[] = ["tr", "en", "ku"];

/**
 * Primary phone/browser language.
 * ku* → Kurdish UI, tr* → Turkish, else English.
 */
export function deviceUiLanguage(): UiLanguage {
  if (typeof navigator === "undefined") return "en";
  const primary = String(navigator.language || "").toLowerCase();
  const base = primary.split("-")[0];
  if (base === "ku" || base === "kmr") return "ku";
  if (base === "tr") return "tr";
  return "en";
}

function readUi(): UiLanguage {
  if (typeof window === "undefined") return "en";
  if (window.localStorage.getItem(UI_MANUAL_KEY) === "1") {
    const ui = window.localStorage.getItem(UI_KEY);
    if (ui === "en" || ui === "tr" || ui === "ku") return ui;
  }
  return deviceUiLanguage();
}

function readApp(key: string, fallback: AppLanguage): AppLanguage {
  if (typeof window === "undefined") return fallback;
  const value = window.localStorage.getItem(key);
  if (
    value === "tr" ||
    value === "en" ||
    value === "de" ||
    value === "es" ||
    value === "fr" ||
    value === "ku"
  ) {
    return value;
  }
  return fallback;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>("en");
  const [nativeLanguage, setNativeLanguageState] = useState<AppLanguage>("tr");
  const [targetLanguage, setTargetLanguageState] = useState<AppLanguage>("en");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const ui = readUi();
    setUiLanguageState(ui);
    window.localStorage.setItem(UI_KEY, ui);
    setNativeLanguageState(readApp(NATIVE_KEY, "tr"));
    setTargetLanguageState(readApp(TARGET_KEY, "en"));
    document.documentElement.lang = ui === "ku" ? "ku" : ui;
    setReady(true);
  }, []);

  const setUiLanguage = useCallback((value: UiLanguage) => {
    setUiLanguageState(value);
    window.localStorage.setItem(UI_KEY, value);
    window.localStorage.setItem(UI_MANUAL_KEY, "1");
    document.documentElement.lang = value === "ku" ? "ku" : value;
  }, []);

  const setNativeLanguage = useCallback((value: AppLanguage) => {
    setNativeLanguageState(value);
    window.localStorage.setItem(NATIVE_KEY, value);
  }, []);

  const setTargetLanguage = useCallback((value: AppLanguage) => {
    setTargetLanguageState(value);
    window.localStorage.setItem(TARGET_KEY, value);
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

  return (
    <LanguageContext.Provider
      value={{
        language: uiLanguage,
        uiLanguage,
        nativeLanguage,
        targetLanguage,
        ready,
        setUiLanguage,
        setNativeLanguage,
        setTargetLanguage,
        toggleLanguage,
        saveLanguages,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
