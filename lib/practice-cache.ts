import type { PracticeCard } from "@/lib/practice-types";

const KEY = "cyllene-practice-cards";
let memory: PracticeCard[] | null = null;

export function readPracticeCacheSync(): PracticeCard[] | null {
  return memory;
}

export function readPracticeCache(): PracticeCard[] | null {
  if (memory) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PracticeCard[];
    if (!Array.isArray(parsed)) return null;
    memory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function writePracticeCache(cards: PracticeCard[]) {
  memory = cards;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(cards));
  } catch {
    /* memory still works */
  }
}

export function clearPracticeCache() {
  memory = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Drop a deleted card so ORDER/MATCH/FILL cannot keep serving it from session cache. */
export function removePracticeCacheCard(cardId: string) {
  const current = memory || readPracticeCache();
  if (!current?.length) return;
  writePracticeCache(current.filter((card) => card.id !== cardId));
}
