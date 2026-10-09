/** Shared SRS → UI helpers for home metrics + My Cards battery. */

export type ProgressLike = {
  state?: string | null;
  review_box?: number | null;
  due_at?: string | null;
};

export type MetricBucket = "toLearn" | "practiced" | "learned";

/**
 * Home counters:
 * - toLearn: NEW, or LEARNING and due now (needs study)
 * - practiced: LEARNING but waiting for the next SRS interval
 * - learned: LEARNED / KNOWN
 */
export function metricBucket(card: ProgressLike, now = Date.now()): MetricBucket {
  const state = (card.state || "NEW").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return "learned";
  if (state === "NEW" || !state) return "toLearn";
  // LEARNING
  if (!card.due_at) return "toLearn";
  const due = Date.parse(card.due_at);
  if (!Number.isFinite(due) || due <= now) return "toLearn";
  return "practiced";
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

type UiLang = "tr" | "en";

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

/** 0 = study now, 1 = waiting in SRS cycle, 2 = learned. */
export function listSortTier(card: ProgressLike, now = Date.now()): 0 | 1 | 2 {
  const state = (card.state || "NEW").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return 2;
  if (state === "NEW" || !state || !card.due_at) return 0;
  const due = Date.parse(card.due_at);
  if (!Number.isFinite(due) || due <= now) return 0;
  return 1;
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
 * Yellow status only for cards already in the cycle that will return later.
 * No “şimdi çalış” on due/new cards; learned has no line either.
 */
export function dueStatusLabel(
  card: ProgressLike,
  lang: UiLang = "tr",
  now = Date.now(),
): string {
  const state = (card.state || "NEW").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return "";
  if (state === "NEW" || !state || !card.due_at) return "";

  const due = Date.parse(card.due_at);
  if (!Number.isFinite(due) || due <= now) return "";

  const tr = lang === "tr";
  const ms = due - now;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;

  if (ms < hour) {
    const n = Math.max(1, Math.round(ms / minute));
    return tr
      ? `${n} dk sonra geri gelir`
      : `returns in ${n} ${plural(n, "minute", "minutes")}`;
  }
  if (ms < day) {
    const n = Math.max(1, Math.round(ms / hour));
    return tr
      ? `${n} saat sonra geri gelir`
      : `returns in ${n} ${plural(n, "hour", "hours")}`;
  }
  if (ms < month) {
    const n = Math.max(1, Math.round(ms / day));
    return tr
      ? `${n} gün sonra geri gelir`
      : `returns in ${n} ${plural(n, "day", "days")}`;
  }
  const n = Math.max(1, Math.round(ms / month));
  return tr
    ? `${n} ay sonra geri gelir`
    : `returns in ${n} ${plural(n, "month", "months")}`;
}
