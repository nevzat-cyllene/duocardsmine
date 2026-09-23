export const REVIEW_INTERVALS_SECONDS = [90, 30 * 60, 12 * 60 * 60, 2 * 24 * 60 * 60, 7 * 24 * 60 * 60, 30 * 24 * 60 * 60, 60 * 24 * 60 * 60, 150 * 24 * 60 * 60];

export type ReviewResult = "correct" | "again";

export function calculateNextReview(previousBox: number, result: ReviewResult, now = new Date()) {
  const safeBox = Math.max(0, Math.min(previousBox, REVIEW_INTERVALS_SECONDS.length - 1));
  const nextBox = result === "correct" ? Math.min(safeBox + 1, REVIEW_INTERVALS_SECONDS.length - 1) : 0;
  const dueAt = new Date(now.getTime() + REVIEW_INTERVALS_SECONDS[nextBox] * 1000);
  return { nextBox, dueAt, state: result === "correct" && nextBox >= REVIEW_INTERVALS_SECONDS.length - 1 ? "LEARNED" : "LEARNING" as const };
}
