/** Weekly activity grid for the home stats panel (DuoCards-style). */

import { t, type UiLanguage } from "@/lib/i18n";

export type DayActivity = {
  key: string;
  label: string;
  isToday: boolean;
  /** XP for the day (correct reviews). Shown in the top circle. */
  xp: number;
  /** Cards created that day. */
  added: number;
  /** All reviews that day. */
  checked: number;
};

export type ActivityStats = {
  days: DayActivity[];
  totalXp: number;
  streakDays: number;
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

function formatDayLabel(dayKey: string, isToday: boolean, lang: UiLanguage) {
  if (isToday) return t(lang, "today");
  const [, month, day] = dayKey.split("-");
  return `${Number(month)}/${Number(day)}`;
}

export type ReviewStamp = {
  created_at: string;
  result?: string | null;
};

/**
 * Last 6 Istanbul calendar days (oldest → today).
 * Circle XP = correct reviews; Checked = all reviews; Added = cards created.
 */
export function buildActivityStats(opts: {
  reviewStamps: ReviewStamp[];
  cardCreatedAts: string[];
  /** Lifetime XP (prefer sum of correct_reviews from progress). */
  totalXp: number;
  streakDays: number;
  language?: UiLanguage;
  now?: Date;
  dayCount?: number;
}): ActivityStats {
  const now = opts.now ?? new Date();
  const lang = opts.language ?? "en";
  const dayCount = opts.dayCount ?? 6;
  const todayKey = istanbulDayKey(now);

  const xpByDay = new Map<string, number>();
  const checkedByDay = new Map<string, number>();
  for (const stamp of opts.reviewStamps) {
    const date = new Date(stamp.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const key = istanbulDayKey(date);
    checkedByDay.set(key, (checkedByDay.get(key) || 0) + 1);
    const result = (stamp.result || "").toLowerCase();
    if (result === "correct" || result === "known") {
      xpByDay.set(key, (xpByDay.get(key) || 0) + 1);
    }
  }

  const addedByDay = new Map<string, number>();
  for (const created of opts.cardCreatedAts) {
    const date = new Date(created);
    if (Number.isNaN(date.getTime())) continue;
    const key = istanbulDayKey(date);
    addedByDay.set(key, (addedByDay.get(key) || 0) + 1);
  }

  const days: DayActivity[] = [];
  for (let i = dayCount - 1; i >= 0; i -= 1) {
    const key = shiftDayKey(todayKey, -i);
    const isToday = key === todayKey;
    days.push({
      key,
      label: formatDayLabel(key, isToday, lang),
      isToday,
      xp: xpByDay.get(key) || 0,
      added: addedByDay.get(key) || 0,
      checked: checkedByDay.get(key) || 0,
    });
  }

  return {
    days,
    totalXp: Math.max(0, Math.round(opts.totalXp)),
    streakDays: Math.max(0, Math.round(opts.streakDays)),
  };
}
