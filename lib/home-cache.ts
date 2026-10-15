import type { HomePayload } from "@/lib/home-types";
import { normalizeStudyLanguage } from "@/lib/study-language";

const KEY = "wordnest-home-v2";
let memory: HomePayload | null = null;

function matchesStudy(payload: HomePayload, studyLanguage?: string | null) {
  const want = normalizeStudyLanguage(studyLanguage);
  if (!want) return true;
  const got = normalizeStudyLanguage(payload.studyLanguage);
  if (!got) return false;
  return got === want;
}

export function readHomeCacheSync(studyLanguage?: string | null): HomePayload | null {
  if (!memory) return null;
  return matchesStudy(memory, studyLanguage) ? memory : null;
}

export function readHomeCache(studyLanguage?: string | null): HomePayload | null {
  const sync = readHomeCacheSync(studyLanguage);
  if (sync) return sync;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomePayload;
    if (!parsed || !Array.isArray(parsed.cards) || !parsed.streakStats || !parsed.activityStats) {
      return null;
    }
    if (!matchesStudy(parsed, studyLanguage)) return null;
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
  try {
    window.dispatchEvent(new CustomEvent("duocards:home-cache", { detail: payload }));
  } catch {
    /* ignore */
  }
}

export function clearHomeCache() {
  memory = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem("wordnest-home-v1");
  } catch {
    /* ignore */
  }
}
