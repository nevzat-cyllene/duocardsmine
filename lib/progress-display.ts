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

/**
 * DuoCards-style line under each word: when it returns for review / learned.
 * Uses due_at + state from SRS (review_box intervals).
 */
export function dueStatusLabel(
  card: ProgressLike,
  lang: UiLang = "tr",
  now = Date.now(),
): string {
  const state = (card.state || "NEW").toUpperCase();
  const tr = lang === "tr";

  if (state === "LEARNED" || state === "KNOWN") {
    return tr ? "öğrenildi" : "learned";
  }

  if (state === "NEW" || !card.due_at) {
    return tr ? "şimdi çalış" : "due now";
  }

  const due = Date.parse(card.due_at);
  if (!Number.isFinite(due) || due <= now) {
    return tr ? "şimdi döndü" : "returns now";
  }

  const ms = due - now;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;

  if (ms < hour) {
    const n = Math.max(1, Math.round(ms / minute));
    return tr
      ? `${n} dk sonra`
      : `in ${n} ${plural(n, "minute", "minutes")}`;
  }
  if (ms < day) {
    const n = Math.max(1, Math.round(ms / hour));
    return tr
      ? `${n} saat sonra`
      : `in ${n} ${plural(n, "hour", "hours")}`;
  }
  if (ms < month) {
    const n = Math.max(1, Math.round(ms / day));
    return tr
      ? `${n} gün sonra geri gelir`
      : `${n} ${plural(n, "day", "days")} until returns back`;
  }
  const n = Math.max(1, Math.round(ms / month));
  return tr
    ? `${n} ay sonra geri gelir`
    : `${n} ${plural(n, "month", "months")} until returns back`;
}
