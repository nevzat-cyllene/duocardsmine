"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UiLanguage = "tr" | "en";
export type AppLanguage = "tr" | "en" | "de" | "es" | "fr";

type LanguageContextValue = {
  language: UiLanguage;
  uiLanguage: UiLanguage;
  nativeLanguage: AppLanguage;
  targetLanguage: AppLanguage;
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
  setUiLanguage: () => {},
  setNativeLanguage: () => {},
  setTargetLanguage: () => {},
  toggleLanguage: () => {},
  saveLanguages: async () => {},
});

const UI_KEY = "wordnest-ui-language";
const NATIVE_KEY = "wordnest-native-language";
const TARGET_KEY = "wordnest-target-language";

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>("tr");
  const [nativeLanguage, setNativeLanguageState] = useState<AppLanguage>("tr");
  const [targetLanguage, setTargetLanguageState] = useState<AppLanguage>("en");

  useEffect(() => {
    const ui = window.localStorage.getItem(UI_KEY);
    const native = window.localStorage.getItem(NATIVE_KEY);
    const target = window.localStorage.getItem(TARGET_KEY);
    if (ui === "tr" || ui === "en") setUiLanguageState(ui);
    if (native === "tr" || native === "en" || native === "de" || native === "es" || native === "fr") setNativeLanguageState(native);
    if (target === "tr" || target === "en" || target === "de" || target === "es" || target === "fr") setTargetLanguageState(target);
  }, []);

  const setUiLanguage = useCallback((value: UiLanguage) => {
    setUiLanguageState(value);
    window.localStorage.setItem(UI_KEY, value);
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
    if (next.uiLanguage) setUiLanguage(next.uiLanguage);
    if (next.nativeLanguage) setNativeLanguage(next.nativeLanguage);
    if (next.targetLanguage) setTargetLanguage(next.targetLanguage);
    try {
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          native_language: next.nativeLanguage ?? nativeLanguage,
          target_language: next.targetLanguage ?? targetLanguage,
        }),
      });
    } catch {
      /* local state already updated */
    }
  }, [nativeLanguage, setNativeLanguage, setTargetLanguage, setUiLanguage, targetLanguage]);

  return (
    <LanguageContext.Provider
      value={{
        language: uiLanguage,
        uiLanguage,
        nativeLanguage,
        targetLanguage,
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
