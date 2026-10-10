"use client";

import { Suspense } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { LanguageProvider } from "@/components/language-provider";
import { NavProgress } from "@/components/nav-progress";
import { SaveToastProvider } from "@/components/save-toast";
import type { LanguageBoot } from "@/lib/language-boot";

export function ThemeProvider({
  children,
  initialLanguages,
}: {
  children: React.ReactNode;
  initialLanguages?: Partial<LanguageBoot>;
}) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      <LanguageProvider initial={initialLanguages}>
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
