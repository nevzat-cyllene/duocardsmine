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
    const state = (p?.state || "NEW").toUpperCase();
    if (state === "KNOWN") return false;
    // The home "To learn" pile is NEW or box 0. A stored future due must not
    // wipe those cards off the deck after the server has already queued them.
    if (state === "NEW" || (state !== "LEARNED" && (p?.review_box || 0) <= 0)) return true;
    if (p?.due_at && Date.parse(p.due_at) > now) return false;
    return state !== "LEARNED" || Boolean(p?.due_at && Date.parse(p.due_at) <= now);
  });
}

/**
 * Correct answers on the 90-second step return in this sitting.
 * The 30-minute step and longer gaps are a later review, not a loading break.
 */
export const SITTING_CONTINUE_MS = 95_000;

export function continuesThisSitting(dueAt: string | number | null | undefined, now = Date.now()) {
  const due = typeof dueAt === "number" ? dueAt : Date.parse(String(dueAt ?? ""));
  if (!Number.isFinite(due)) return false;
  const wait = due - now;
  return wait <= SITTING_CONTINUE_MS && wait >= -5_000;
}

/**
 * The white waiting card is only for a card this sitting already parked,
 * or for a short review that can join cards still on screen.
 * An empty cold open must show the empty state instead of waiting forever.
 */
export function shouldHoldForUpcomingCard(input: {
  parkedCount: number;
  visibleCount: number;
  nextDueAt?: string | null;
  now?: number;
}) {
  if (input.parkedCount > 0) return true;
  return input.visibleCount > 0 && continuesThisSitting(input.nextDueAt, input.now);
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
