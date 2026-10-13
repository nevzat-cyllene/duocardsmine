/** Leitner-style boxes 0–7 (8 steps). Index = box after the review. */
export const REVIEW_INTERVALS_SECONDS = [
  90, // again / box 0 — come back in ~1.5 min
  30 * 60, // box 1 — 30 min
  12 * 60 * 60, // box 2 — 12 h
  2 * 24 * 60 * 60, // box 3 — 2 d
  7 * 24 * 60 * 60, // box 4 — 7 d
  30 * 24 * 60 * 60, // box 5 — 30 d
  60 * 24 * 60 * 60, // box 6 — 60 d
  150 * 24 * 60 * 60, // box 7 — 150 d (LEARNED)
] as const;

export const MAX_REVIEW_BOX = REVIEW_INTERVALS_SECONDS.length - 1;

export type ReviewResult = "correct" | "again";
export type ProgressState = "LEARNING" | "LEARNED";

export function calculateNextReview(
  previousBox: number,
  result: ReviewResult,
  now = new Date(),
): { nextBox: number; dueAt: Date; state: ProgressState } {
  const safeBox = Math.max(0, Math.min(Number(previousBox) || 0, MAX_REVIEW_BOX));
  const nextBox =
    result === "correct" ? Math.min(safeBox + 1, MAX_REVIEW_BOX) : 0;
  const interval = REVIEW_INTERVALS_SECONDS[nextBox] ?? REVIEW_INTERVALS_SECONDS[0];
  const dueAt = new Date(now.getTime() + interval * 1000);
  // Only the top box is LEARNED; "again" always returns to LEARNING at box 0.
  const state: ProgressState =
    result === "correct" && nextBox >= MAX_REVIEW_BOX ? "LEARNED" : "LEARNING";
  return { nextBox, dueAt, state };
}
