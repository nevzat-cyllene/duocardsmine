import { sanitizeCardTextFields } from "@/lib/example-safety";
import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";
import { normalizeStudyLanguage } from "@/lib/study-language";

const KEY = "wordnest-learn-queue-v3";
let memory: LearnQueuePayload | null = null;

function sanitizeQueue(queue: LearnCard[]): LearnCard[] {
  return queue.map((card) => {
    const safe = sanitizeCardTextFields(card);
    return { ...card, ...safe };
  });
}

function sanitizePayload(payload: LearnQueuePayload): LearnQueuePayload {
  return { ...payload, queue: sanitizeQueue(payload.queue) };
}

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
  if (!matchesStudy(memory, studyLanguage)) return null;
  return sanitizePayload(memory);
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
    const safe = sanitizePayload(parsed);
    memory = safe;
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(safe));
    } catch {
      /* ignore */
    }
    return safe;
  } catch {
    return null;
  }
}

export function writeLearnCache(payload: LearnQueuePayload) {
  memory = sanitizePayload(payload);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* quota — memory cache still works */
  }
}

export function updateLearnCacheQueue(queue: LearnCard[]) {
  const current = memory || readLearnCache();
  if (!current) return;
  writeLearnCache({ ...current, queue: sanitizeQueue(queue) });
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
