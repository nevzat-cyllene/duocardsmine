import type { AppLanguage } from "@/lib/language-boot";

/**
 * Study (target) languages with full dictionary / enrich / example pipeline.
 * Other codes stay selectable for preferences, but card creation is gated.
 */
export const READY_STUDY_LANGUAGES = ["en", "ku"] as const satisfies readonly AppLanguage[];

export type ReadyStudyLanguage = (typeof READY_STUDY_LANGUAGES)[number];

export function isStudyLanguageReady(code: string | null | undefined): code is ReadyStudyLanguage {
  const c = String(code || "").trim().toLowerCase();
  return (READY_STUDY_LANGUAGES as readonly string[]).includes(c);
}

/** Languages offered in settings that are not yet ready for word study. */
export function isStudyLanguageComingSoon(code: string | null | undefined): boolean {
  const c = String(code || "").trim().toLowerCase();
  if (!c) return false;
  return !isStudyLanguageReady(c);
}
