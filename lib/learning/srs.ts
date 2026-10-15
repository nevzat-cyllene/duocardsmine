/** Leitner-style boxes 0–7 (8 steps). Index = box after the review. */
export const REVIEW_INTERVALS_SECONDS = [
  90, // again / box 0 — come back in ~1.5 min
  30 * 60, // box 1 — 30 min
  12 * 60 * 60, // box 2 — 12 h
  2 * 24 * 60 * 60, // box 3 — 2 d
  7 * 24 * 60 * 60, // box 4 — 7 d
  30 * 24 * 60 * 60, // box 5 — 30 d
  60 * 24 * 60 * 60, // box 6 — 60 d
  120 * 24 * 60 * 60, // box 7 — 120 d; next correct → LEARNED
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

  if (result === "again") {
    const interval = REVIEW_INTERVALS_SECONDS[0];
    return {
      nextBox: 0,
      dueAt: new Date(now.getTime() + interval * 1000),
      state: "LEARNING",
    };
  }

  // Already waited the 120d box — one more correct graduates to LEARNED.
  if (safeBox >= MAX_REVIEW_BOX) {
    const interval = REVIEW_INTERVALS_SECONDS[MAX_REVIEW_BOX];
    return {
      nextBox: MAX_REVIEW_BOX,
      dueAt: new Date(now.getTime() + interval * 1000),
      state: "LEARNED",
    };
  }

  const nextBox = safeBox + 1;
  const interval = REVIEW_INTERVALS_SECONDS[nextBox] ?? REVIEW_INTERVALS_SECONDS[0];
  return {
    nextBox,
    dueAt: new Date(now.getTime() + interval * 1000),
    state: "LEARNING",
  };
}
