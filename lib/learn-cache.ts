import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";

const KEY = "wordnest-learn-queue";
let memory: LearnQueuePayload | null = null;

/** Module-level cache only — safe to call during render (no hydration mismatch on hard loads). */
export function readLearnCacheSync(): LearnQueuePayload | null {
  return memory;
}

/** Module cache, then sessionStorage (survives a reload within the tab). */
export function readLearnCache(): LearnQueuePayload | null {
  if (memory) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnQueuePayload;
    if (!parsed || !Array.isArray(parsed.queue) || !parsed.streakStats) return null;
    memory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLearnCache(payload: LearnQueuePayload) {
  memory = payload;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* quota — memory cache still works */
  }
}

export function updateLearnCacheQueue(queue: LearnCard[]) {
  const current = memory || readLearnCache();
  if (!current) return;
  writeLearnCache({ ...current, queue });
}

export function clearLearnCache() {
  memory = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
