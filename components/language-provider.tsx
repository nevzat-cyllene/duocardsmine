"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type UiLanguage = "tr" | "en";
const LanguageContext = createContext<{ language: UiLanguage; toggleLanguage: () => void }>({ language: "tr", toggleLanguage: () => {} });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<UiLanguage>("tr");
  useEffect(() => { const stored = window.localStorage.getItem("wordnest-ui-language"); if (stored === "tr" || stored === "en") setLanguage(stored); }, []);
  function toggleLanguage() { setLanguage((current) => { const next = current === "tr" ? "en" : "tr"; window.localStorage.setItem("wordnest-ui-language", next); return next; }); }
  return <LanguageContext.Provider value={{ language, toggleLanguage }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() { return useContext(LanguageContext); }
