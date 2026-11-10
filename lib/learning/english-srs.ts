/** Published DuoCards intervals: https://duocards.com/en/faqs/
 * Box zero is new/relearning. The immediate miss loop and daily budget are our explicit
 * workload policy, not claims about DuoCards' unpublished implementation.
 */
export const ENGLISH_INTERVALS_SECONDS = [90, 90, 1800, 43200, 172800, 1209600, 5184000] as const;
export const ENGLISH_DAILY_NEW_LIMIT = 20;
export const ENGLISH_ACTIVE_LIMIT = 20;
export const ENGLISH_INTRO_BATCH = 20;

export function calculateEnglishReview(previousBox: number, result: "correct" | "again", now = new Date()) {
  const box = Math.max(0, Math.min(6, Math.trunc(Number(previousBox) || 0)));
  const nextBox = result === "again" ? Math.max(0, box - 1) : Math.min(6, box + 1);
  // A miss is practice-loop feedback, not a successful spaced repetition.
  // Keep it due now so the client can park it at the end of the active 20.
  const seconds = result === "again" ? 0 : ENGLISH_INTERVALS_SECONDS[nextBox];
  return { nextBox, dueAt: new Date(now.getTime() + seconds * 1000),
    state: result === "correct" && box >= 6 ? "LEARNED" : "LEARNING" };
}

export function studyDay(timestamp: string | number | Date, timeZone = "Europe/Istanbul") {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function englishReviewDirection(box: number, hasTranslation: boolean) {
  return hasTranslation && box > 0 && box % 2 === 1 ? "native_to_target" : "target_to_native";
}
