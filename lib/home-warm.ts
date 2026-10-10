import { writeHomeCache } from "@/lib/home-cache";
import type { HomePayload } from "@/lib/home-types";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";

export function seedHomeCaches(payload: HomePayload) {
  writeHomeCache(payload);
  writeLearnCache(payload.learn);
  if (payload.practiceCards.length) writePracticeCache(payload.practiceCards);
}

/** Prefetch /api/home and seed caches before leaving the login screen. */
export async function warmHomeFromApi(): Promise<boolean> {
  try {
    const response = await fetch("/api/home", { cache: "no-store" });
    if (!response.ok) return false;
    const fresh = (await response.json()) as HomePayload;
    seedHomeCaches(fresh);
    return true;
  } catch {
    return false;
  }
}
