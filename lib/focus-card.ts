import { sanitizeCardTextFields } from "@/lib/example-safety";
import type { LearnCard } from "@/lib/learn-types";

const KEY = "wordnest-focus-card";

/** Stash a card so /learn can open directly on it (My Cards → study). */
export function writeFocusCard(card: LearnCard) {
  if (typeof window === "undefined") return;
  try {
    const safe = { ...card, ...sanitizeCardTextFields(card) };
    window.sessionStorage.setItem(KEY, JSON.stringify(safe));
  } catch {
    /* ignore */
  }
}

export function takeFocusCard(expectedId?: string | null): LearnCard | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const card = JSON.parse(raw) as LearnCard;
    if (!card?.id || !card.target) return null;
    if (expectedId && card.id !== expectedId) return null;
    return { ...card, ...sanitizeCardTextFields(card) };
  } catch {
    return null;
  }
}

export function prioritizeLearnCard(queue: LearnCard[], focus: LearnCard): LearnCard[] {
  const rest = queue.filter((item) => item.id !== focus.id);
  return [focus, ...rest];
}
