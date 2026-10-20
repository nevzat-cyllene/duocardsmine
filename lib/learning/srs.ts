/** Leitner-style boxes 0–5. Index = box after the review. */
export const REVIEW_INTERVALS_SECONDS = [
  90, // again / box 0 — come back in ~1.5 min
  30 * 60, // box 1 — 30 min
  12 * 60 * 60, // box 2 — 12 h
  24 * 60 * 60, // box 3 — 24 h
  7 * 24 * 60 * 60, // box 4 — 7 d
  30 * 24 * 60 * 60, // box 5 — 30 d; next correct → LEARNED
] as const;

export const MAX_REVIEW_BOX = REVIEW_INTERVALS_SECONDS.length - 1;

export type ReviewResult = "correct" | "again";
export type ProgressState = "LEARNING" | "LEARNED";

export function calculateNextReview(
  previousBox: number,
  result: ReviewResult,
  now = new Date(),
): { nextBox: number; dueAt: Date; state: ProgressState } {
  // Clamp legacy DB boxes (6–7) into the shorter ladder.
  const safeBox = Math.max(0, Math.min(Number(previousBox) || 0, MAX_REVIEW_BOX));

  if (result === "again") {
    // DuoCards-style: drop one box — not a full ladder reset.
    // dueAt = now so a restart rebuild still includes the card in the queue.
    return {
      nextBox: Math.max(0, safeBox - 1),
      dueAt: new Date(now.getTime()),
      state: "LEARNING",
    };
  }

  // Already at the top box — one more correct graduates to LEARNED.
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
