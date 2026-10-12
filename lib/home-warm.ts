import { writeHomeCache } from "@/lib/home-cache";
import type { HomePayload } from "@/lib/home-types";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";
import { normalizeStudyLanguage } from "@/lib/study-language";

export function seedHomeCaches(payload: HomePayload) {
  writeHomeCache(payload);
  writeLearnCache(payload.learn);
  if (payload.practiceCards.length) writePracticeCache(payload.practiceCards);
}

/** Prefetch /api/home for the active study language and seed caches. */
export async function warmHomeFromApi(studyLanguage?: string | null): Promise<boolean> {
  try {
    const lang = normalizeStudyLanguage(studyLanguage);
    const url = lang ? `/api/home?lang=${encodeURIComponent(lang)}` : "/api/home";
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return false;
    const fresh = (await response.json()) as HomePayload;
    seedHomeCaches(fresh);
    return true;
  } catch {
    return false;
  }
}
