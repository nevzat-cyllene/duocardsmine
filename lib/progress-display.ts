/** Shared SRS → UI helpers for home metrics + My Cards battery. */

import { tFill, type UiLanguage } from "@/lib/i18n";

export type ProgressLike = {
  state?: string | null;
  review_box?: number | null;
  due_at?: string | null;
};

export type MetricBucket = "toLearn" | "practiced" | "learned";

/**
 * Right-swipe success puts review_box ≥ 1 and a future due_at.
 * Left-swipe "again" resets box to 0 — still needs study → not practiced.
 * My Cards return-label uses the same rule (label present ⇔ practiced).
 */
export function isPracticedWaiting(card: ProgressLike, now = Date.now()): boolean {
  const state = (card.state || "NEW").toUpperCase();
  if (state !== "LEARNING") return false;
  const box = Math.max(0, Number(card.review_box) || 0);
  if (box < 1) return false;
  if (!card.due_at) return false;
  const due = Date.parse(card.due_at);
  return Number.isFinite(due) && due > now;
}

/**
 * Home counters:
 * - toLearn: never right-swiped (NEW), again/reset (box 0), or due again now
 * - practiced: right-swiped at least once and still waiting for due_at
 * - learned: LEARNED / KNOWN
 *
 * Intervals after each correct swipe (then back to toLearn when due):
 * box1 30m → box2 12h → box3 2d → box4 7d → box5 30d → box6 60d → box7 120d → learned
 */
export function metricBucket(card: ProgressLike, now = Date.now()): MetricBucket {
  const state = (card.state || "NEW").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return "learned";
  if (isPracticedWaiting(card, now)) return "practiced";
  return "toLearn";
}

/**
 * Battery fill 0–100 and tone from review_box (0–7) + state.
 * Mimics DuoCards-style charge: empty → amber → green → full.
 */
export function batteryLevel(card: ProgressLike) {
  const state = (card.state || "NEW").toUpperCase();
  const box = Math.max(0, Math.min(7, card.review_box ?? 0));

  if (state === "LEARNED" || state === "KNOWN") {
    return { pct: 100, tone: "full" as const };
  }
  if (state === "NEW" || !state) {
    return { pct: 18, tone: "low" as const };
  }

  // LEARNING: box 0 ≈ 28%, box 6 ≈ 92%
  const pct = Math.round(28 + (box / 7) * 64);
  if (pct < 40) return { pct, tone: "low" as const };
  if (pct < 72) return { pct, tone: "mid" as const };
  return { pct, tone: "high" as const };
}

export function batteryToneClass(tone: "low" | "mid" | "high" | "full") {
  if (tone === "full" || tone === "high") return "bg-learned";
  if (tone === "mid") return "bg-practiced";
  return "bg-to-learn";
}

type UiLang = UiLanguage;

/** 0 = study now (toLearn), 1 = waiting (practiced), 2 = learned. */
export function listSortTier(card: ProgressLike, now = Date.now()): 0 | 1 | 2 {
  const state = (card.state || "NEW").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return 2;
  if (isPracticedWaiting(card, now)) return 1;
  return 0;
}

function dueTimestamp(card: ProgressLike): number {
  if (!card.due_at) return 0;
  const due = Date.parse(card.due_at);
  return Number.isFinite(due) ? due : 0;
}

/**
 * My Cards order:
 * 1) needs study now (NEW / due)
 * 2) waiting — soonest return first (2h → 12h → 1d → …)
 * 3) learned last
 */
export function compareCardsForList(
  a: ProgressLike & { target?: string },
  b: ProgressLike & { target?: string },
  now = Date.now(),
): number {
  const ta = listSortTier(a, now);
  const tb = listSortTier(b, now);
  if (ta !== tb) return ta - tb;

  if (ta === 0) {
    // Due/overdue first (oldest due), then brand-new with no due_at.
    const da = dueTimestamp(a) || 0;
    const db = dueTimestamp(b) || 0;
    if (da !== db) return da - db;
  }

  if (ta === 1) {
    // Waiting: shorter remaining interval first.
    return dueTimestamp(a) - dueTimestamp(b);
  }

  // Learned: alphabetical for a stable tail.
  return String(a.target || "").localeCompare(String(b.target || ""), "en");
}

/**
 * Yellow “returns in …” only for practiced cards (same rule as home practiced).
 * No label ⇒ not practiced ⇒ belongs in toLearn.
 */
export function dueStatusLabel(
  card: ProgressLike,
  lang: UiLang = "tr",
  now = Date.now(),
): string {
  if (!isPracticedWaiting(card, now) || !card.due_at) return "";

  const due = Date.parse(card.due_at);
  if (!Number.isFinite(due)) return "";

  const ms = due - now;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;

  if (ms < hour) {
    const n = Math.max(1, Math.round(ms / minute));
    return tFill(lang, "returnsInMinutes", { n });
  }
  if (ms < day) {
    const n = Math.max(1, Math.round(ms / hour));
    return tFill(lang, "returnsInHours", { n });
  }
  if (ms < month) {
    const n = Math.max(1, Math.round(ms / day));
    return tFill(lang, "returnsInDays", { n });
  }
  const n = Math.max(1, Math.round(ms / month));
  return tFill(lang, "returnsInMonths", { n });
}
