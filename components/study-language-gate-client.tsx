"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { StudyLanguageGate } from "@/components/study-language-gate";
import { isStudyLanguageReady } from "@/lib/study-language-support";

/** Renders children only when the active study language is ready. */
export function StudyLanguageGateClient({ children }: { children: ReactNode }) {
  const { targetLanguage } = useLanguage();
  if (!isStudyLanguageReady(targetLanguage)) {
    return <StudyLanguageGate />;
  }
  return <>{children}</>;
}
