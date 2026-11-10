import type { LearnCard } from "@/lib/learn-types";
import { applyProgressPatches } from "@/lib/progress-live";
import { pendingReviewIds } from "@/lib/review-outbox";

/** Apply local receipts before any stale home, focus, or network queue is displayed. */
export function reconcileLearnCards(
  cards: LearnCard[],
  studyLanguage = "en",
  userId?: string,
  now = Date.now(),
  keepId?: string | null,
) {
  const pending = pendingReviewIds(userId);
  const seen = new Set<string>();
  return applyProgressPatches(cards).filter((card) => {
    if (seen.has(card.id) || pending.has(card.id)) return false;
    seen.add(card.id);
    // My Cards opens this card on purpose, even when it is learned or not due yet.
    if (keepId && card.id === keepId) return true;
    if (studyLanguage !== "en") return true;
    const p = card.progress;
    if (p?.state === "KNOWN") return false;
    if (p?.due_at && Date.parse(p.due_at) > now) return false;
    return p?.state !== "LEARNED" || Boolean(p.due_at && Date.parse(p.due_at) <= now);
  });
}

/** Select a seamless continuation without duplicating cards still on screen. */
export function selectLearnRefill(
  current: LearnCard[], incoming: LearnCard[], seenIds: Set<string>, studyLanguage: string,
  userId?: string, now = Date.now(),
) {
  const currentIds = new Set(current.map((card) => card.id));
  return reconcileLearnCards(incoming, studyLanguage, userId, now).filter((card) => {
    if (currentIds.has(card.id)) return false;
    if (!seenIds.has(card.id)) return true;
    const due = card.progress?.due_at ? Date.parse(card.progress.due_at) : NaN;
    return Number.isFinite(due) && due <= now;
  });
}
