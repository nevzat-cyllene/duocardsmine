import type { PracticeCard } from "@/lib/practice-types";

/** Soft-randomize within a band so the same top cards don't always appear first. */
export function softShuffle<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function ts(value?: string | null) {
  if (!value) return 0;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Left-swipe ("again") resets review_box to 0 and bumps incorrect_reviews.
 * Those cards must stay at the front of practice / learn queues.
 */
export function isResetPriority(card: PracticeCard) {
  const box = card.review_box ?? 0;
  const incorrect = card.incorrect_reviews ?? 0;
  if (incorrect > 0 && box === 0) return true;
  if (card.state === "LEARNING" && box === 0 && (card.total_reviews ?? 0) > 0) return true;
  return false;
}

export function isDue(card: PracticeCard, now = Date.now()) {
  if (!card.due_at) return false;
  return ts(card.due_at) <= now;
}

/**
 * Rank key: higher = more urgent.
 * 1) reset / left-swiped
 * 2) due now
 * 3) recently studied
 * 4) recently updated / created
 */
export function practiceUrgency(card: PracticeCard, now = Date.now()) {
  let score = 0;
  if (isResetPriority(card)) score += 1_000_000_000;
  if (isDue(card, now)) score += 100_000_000;
  if (card.state === "NEW" || !card.state) score += 10_000_000;
  if (card.state === "LEARNING") score += 5_000_000;
  score += Math.min(ts(card.last_reviewed_at), now);
  score += Math.floor(ts(card.updated_at) / 10);
  score += Math.floor(ts(card.created_at) / 100);
  // More misses → slightly higher (still below reset/due bands when box>0)
  score += Math.min(50_000, (card.incorrect_reviews ?? 0) * 1_000);
  return score;
}

export function rankPracticeCards(cards: PracticeCard[], now = Date.now()) {
  return [...cards]
    .filter((card) => Boolean(card.target?.trim()))
    .sort((a, b) => practiceUrgency(b, now) - practiceUrgency(a, now));
}

/**
 * Build a practice set:
 * - prefer reset / due / recent
 * - soft-shuffle inside a wider band so rounds aren't identical
 * - optionally exclude previous round ids when the deck is large enough
 */
export function pickPracticeSet(
  cards: PracticeCard[],
  count: number,
  options?: { excludeIds?: string[]; bandMultiplier?: number; requireTranslation?: boolean },
) {
  const requireTranslation = options?.requireTranslation ?? false;
  const eligible = cards.filter((card) => {
    if (!card.target?.trim()) return false;
    if (requireTranslation && !(card.translation || "").trim()) return false;
    return true;
  });
  if (!eligible.length || count <= 0) return [] as PracticeCard[];

  const ranked = rankPracticeCards(eligible);
  const exclude = new Set(options?.excludeIds || []);
  const fresh = ranked.filter((card) => !exclude.has(card.id));
  const recycled = ranked.filter((card) => exclude.has(card.id));
  const need = Math.min(count, ranked.length);
  const ordered =
    fresh.length >= need ? fresh : [...fresh, ...recycled];

  const bandSize = Math.min(
    ordered.length,
    Math.max(need, Math.ceil(need * (options?.bandMultiplier ?? 2.2))),
  );
  const band = ordered.slice(0, bandSize);

  // Keep absolute reset priorities at the front of the band, shuffle the rest.
  const resets = band.filter(isResetPriority);
  const rest = softShuffle(band.filter((card) => !isResetPriority(card)));
  const mixed = [...resets, ...rest];
  return mixed.slice(0, need);
}
