"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UiLanguage = "tr" | "en";
export type AppLanguage = "tr" | "en" | "de" | "es" | "fr";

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
  saveLanguages: (next: { uiLanguage?: UiLanguage; nativeLanguage?: AppLanguage; targetLanguage?: AppLanguage }) => Promise<void>;
};

const LanguageContext = createContext<LanguageContextValue>({
  language: "tr",
  uiLanguage: "tr",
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
const NATIVE_KEY = "wordnest-native-language";
const TARGET_KEY = "wordnest-target-language";

/** UI only supports tr/en — Turkish devices get TR, everything else EN. */
function deviceUiLanguage(): UiLanguage {
  if (typeof navigator === "undefined") return "en";
  const tags = [navigator.language, ...(navigator.languages || [])].filter(Boolean);
  for (const tag of tags) {
    const base = String(tag).toLowerCase().split("-")[0];
    if (base === "tr") return "tr";
  }
  return "en";
}

function readUi(): UiLanguage {
  if (typeof window === "undefined") return "en";
  const ui = window.localStorage.getItem(UI_KEY);
  if (ui === "en" || ui === "tr") return ui;
  return deviceUiLanguage();
}

function readApp(key: string, fallback: AppLanguage): AppLanguage {
  if (typeof window === "undefined") return fallback;
  const value = window.localStorage.getItem(key);
  if (value === "tr" || value === "en" || value === "de" || value === "es" || value === "fr") return value;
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
    // Persist device default once so the choice stays stable after first visit.
    if (!window.localStorage.getItem(UI_KEY)) {
      window.localStorage.setItem(UI_KEY, ui);
    }
    setNativeLanguageState(readApp(NATIVE_KEY, "tr"));
    setTargetLanguageState(readApp(TARGET_KEY, "en"));
    document.documentElement.lang = ui;
    setReady(true);
  }, []);

  const setUiLanguage = useCallback((value: UiLanguage) => {
    setUiLanguageState(value);
    window.localStorage.setItem(UI_KEY, value);
    document.documentElement.lang = value;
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
    setUiLanguage(uiLanguage === "tr" ? "en" : "tr");
  }, [setUiLanguage, uiLanguage]);

  const saveLanguages = useCallback(async (next: { uiLanguage?: UiLanguage; nativeLanguage?: AppLanguage; targetLanguage?: AppLanguage }) => {
    const native = next.nativeLanguage ?? nativeLanguage;
    const target = next.targetLanguage ?? targetLanguage;
    // Local first — UI / next screen must never wait on the network.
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
  }, [nativeLanguage, setNativeLanguage, setTargetLanguage, setUiLanguage, targetLanguage]);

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
