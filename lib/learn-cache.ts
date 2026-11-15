import { sanitizeCardTextFields } from "@/lib/example-safety";
import type { LearnCard, LearnQueuePayload } from "@/lib/learn-types";
import { normalizeStudyLanguage } from "@/lib/study-language";
import { reconcileLearnCards } from "@/lib/learn-reconcile";

const KEY = "wordnest-learn-queue-v5";
let memory: LearnQueuePayload | null = null;

function sanitizeQueue(queue: LearnCard[]): LearnCard[] {
  return queue.map((card) => {
    const safe = sanitizeCardTextFields(card, card.study_language === "en");
    return { ...card, ...safe };
  });
}

function sanitizePayload(payload: LearnQueuePayload): LearnQueuePayload {
  return { ...payload, queue: sanitizeQueue(reconcileLearnCards(payload.queue, payload.studyLanguage || "en", payload.userId)) };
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

function peekLearnCache(): LearnQueuePayload | null {
  if (memory?.queue) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnQueuePayload;
    if (!parsed || !Array.isArray(parsed.queue)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLearnCache(payload: LearnQueuePayload, options?: { force?: boolean }) {
  const current = options?.force ? null : peekLearnCache();
  // A deck the learner already left must survive a late home/queue prefetch.
  if (current?.resume && current.queue.length > 0 && !payload.resume) {
    const kept: LearnQueuePayload = {
      ...current,
      streakStats: payload.streakStats || current.streakStats,
      userId: payload.userId || current.userId,
      resume: true,
    };
    memory = kept;
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      /* quota — memory cache still works */
    }
    return;
  }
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
  writeLearnCache({ ...current, queue: sanitizeQueue(queue), resume: true });
}

/** Merge edited fields into a cached queue card (learn keep-alive must see saves). */
export function patchLearnCacheCard(id: string, patch: Partial<LearnCard>) {
  const current = memory || readLearnCache();
  if (!current?.queue?.length) return;
  let touched = false;
  const queue = current.queue.map((card) => {
    if (card.id !== id) return card;
    touched = true;
    const merged = { ...card, ...patch };
    return { ...merged, ...sanitizeCardTextFields(merged, merged.study_language === "en") };
  });
  if (!touched) return;
  writeLearnCache({ ...current, queue });
}

export type CardUpdatedDetail = {
  notes?: string | null;
  id: string;
  target?: string;
  translation?: string | null;
  definition?: string | null;
  example?: string | null;
  example_translation?: string | null;
  phonetic?: string | null;
  image_url?: string | null;
  synonyms?: string[] | null;
  usage_note?: string | null;
};

/** Patch learn cache + notify keep-alive LearningSession (and any other listeners). */
export function notifyCardUpdated(detail: CardUpdatedDetail) {
  if (!detail?.id) return;
  patchLearnCacheCard(detail.id, detail);
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("wordnest:card-updated", { detail }));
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
