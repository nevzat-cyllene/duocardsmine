import type { HomePayload } from "@/lib/home-types";

const KEY = "wordnest-home-v1";
let memory: HomePayload | null = null;

export function readHomeCacheSync(): HomePayload | null {
  return memory;
}

export function readHomeCache(): HomePayload | null {
  if (memory) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomePayload;
    if (!parsed || !Array.isArray(parsed.cards) || !parsed.streakStats || !parsed.activityStats) {
      return null;
    }
    memory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function writeHomeCache(payload: HomePayload) {
  memory = payload;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* quota — memory still works */
  }
}

export function clearHomeCache() {
  memory = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
