import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";
import { normalizeStudyLanguage } from "@/lib/study-language";

const KEY = "wordnest-learn-queue-v2";
let memory: LearnQueuePayload | null = null;

function matchesStudy(payload: LearnQueuePayload, studyLanguage?: string | null) {
  const want = normalizeStudyLanguage(studyLanguage);
  if (!want) return true;
  const got = normalizeStudyLanguage(payload.studyLanguage);
  // Legacy cache without studyLanguage — treat as stale when a lang is requested.
  if (!got) return false;
  return got === want;
}

/** Module-level cache only — safe to call during render (no hydration mismatch on hard loads). */
export function readLearnCacheSync(studyLanguage?: string | null): LearnQueuePayload | null {
  if (!memory) return null;
  return matchesStudy(memory, studyLanguage) ? memory : null;
}

/** Module cache, then sessionStorage (survives a reload within the tab). */
export function readLearnCache(studyLanguage?: string | null): LearnQueuePayload | null {
  const sync = readLearnCacheSync(studyLanguage);
  if (sync) return sync;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnQueuePayload;
    if (!parsed || !Array.isArray(parsed.queue) || !parsed.streakStats) return null;
    if (!matchesStudy(parsed, studyLanguage)) return null;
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
    // Drop legacy key from older builds.
    window.sessionStorage.removeItem("wordnest-learn-queue");
  } catch {
    /* ignore */
  }
}
