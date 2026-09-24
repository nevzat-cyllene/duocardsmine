/** DuoCards-style: earn fires by reviewing; ~5 fires/day keeps the streak. */

export const DAILY_FIRE_GOAL = 5;

export type StreakStats = {
  /** Consecutive days meeting the daily fire goal (incl. today if met, or yesterday if today still open). */
  streakDays: number;
  /** Reviews completed today (Istanbul calendar day). */
  todayFires: number;
  /** Fires needed today to keep/extend streak. */
  dailyGoal: number;
  /** Whether today's goal is already met. */
  todayGoalMet: boolean;
};

function istanbulDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return utc.toISOString().slice(0, 10);
}

/** Build fire counts per Istanbul calendar day from review timestamps. */
export function computeStreakStats(
  reviewTimestamps: Array<string | Date>,
  dailyGoal = DAILY_FIRE_GOAL,
  now = new Date(),
): StreakStats {
  const counts = new Map<string, number>();
  for (const stamp of reviewTimestamps) {
    const date = typeof stamp === "string" ? new Date(stamp) : stamp;
    if (Number.isNaN(date.getTime())) continue;
    const key = istanbulDayKey(date);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const todayKey = istanbulDayKey(now);
  const todayFires = counts.get(todayKey) || 0;
  const todayGoalMet = todayFires >= dailyGoal;

  // Streak: walk back from today if goal met, else from yesterday
  let cursor = todayGoalMet ? todayKey : shiftDayKey(todayKey, -1);
  let streakDays = 0;

  // If today not met and yesterday also not met → streak is 0
  while ((counts.get(cursor) || 0) >= dailyGoal) {
    streakDays += 1;
    cursor = shiftDayKey(cursor, -1);
    if (streakDays > 1000) break;
  }

  return {
    streakDays,
    todayFires,
    dailyGoal,
    todayGoalMet,
  };
}
