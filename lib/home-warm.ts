import { writeHomeCache } from "@/lib/home-cache";
import type { HomePayload } from "@/lib/home-types";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";
import { normalizeStudyLanguage } from "@/lib/study-language";

export function seedHomeCaches(payload: HomePayload) {
  writeHomeCache(payload);
  writeLearnCache(payload.learn);
  if (payload.practiceCards.length) writePracticeCache(payload.practiceCards, payload.studyLanguage);
}

/** Prefetch /api/home for the active study language and seed caches. */
export async function warmHomeFromApi(studyLanguage?: string | null): Promise<boolean> {
  const lang = normalizeStudyLanguage(studyLanguage);
  const url = lang ? `/api/home?lang=${encodeURIComponent(lang)}` : "/api/home";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        if (attempt === 0 && (response.status >= 500 || response.status === 401)) {
          await new Promise((resolve) => setTimeout(resolve, 280));
          continue;
        }
        return false;
      }
      const fresh = (await response.json()) as HomePayload;
      seedHomeCaches(fresh);
      return true;
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 280));
        continue;
      }
      return false;
    }
  }
  return false;
}
