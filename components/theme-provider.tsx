"use client";

import { Suspense } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { LanguageProvider } from "@/components/language-provider";
import { NavProgress } from "@/components/nav-progress";
import { SaveToastProvider } from "@/components/save-toast";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      <LanguageProvider>
        <SaveToastProvider>
          <Suspense fallback={null}>
            <NavProgress />
          </Suspense>
          {children}
        </SaveToastProvider>
      </LanguageProvider>
    </NextThemesProvider>
  );
}
