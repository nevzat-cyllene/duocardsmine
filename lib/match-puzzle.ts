import {
  isMatchFresh,
  isMatchMiss,
  isMatchWordDue,
  type MatchSrsState,
  type MatchWordProgress,
} from "@/lib/match-seen";
import { pickExpandingPracticeSet, softShuffle } from "@/lib/practice-priority";
import type { PracticeCard } from "@/lib/practice-types";

export const MATCH_PAIR_COUNT = 7;

function ts(value?: string | null) {
  if (!value) return 0;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : 0;
}

/** Skip learned / long-interval flashcards — MATCH is for fresh practice. */
export function isMatchBaseEligible(card: PracticeCard, now = Date.now()) {
  if (!(card.target || "").trim()) return false;
  if (!(card.translation || "").trim()) return false;
  if (card.state === "LEARNED") return false;
  if ((card.review_box ?? 0) >= 4) return false;
  const due = ts(card.due_at);
  if (due > now + 2 * 24 * 60 * 60 * 1000) return false;
  return true;
}

/**
 * 1) Due misses first (revisit ladder)
 * 2) Never-seen / other fresh
 * 3) Only if those pools are empty: correct ladder (2h/12h/24h)
 */
export function pickMatchRoundCandidates(
  cards: PracticeCard[],
  count: number,
  srs: MatchSrsState,
  now = Date.now(),
): PracticeCard[] {
  const base = cards.filter((card) => isMatchBaseEligible(card, now));
  if (!base.length || count <= 0) return [];

  const missDue: PracticeCard[] = [];
  const neverSeen: PracticeCard[] = [];
  const otherFresh: PracticeCard[] = [];
  const correctDuePool: PracticeCard[] = [];

  for (const card of base) {
    const progress: MatchWordProgress | undefined = srs.byId[card.id];
    if (!isMatchWordDue(progress, srs.turn, now)) continue;

    if (isMatchMiss(progress)) {
      missDue.push(card);
      continue;
    }
    if (!progress) {
      neverSeen.push(card);
      continue;
    }
    if (isMatchFresh(progress)) {
      otherFresh.push(card);
      continue;
    }
    correctDuePool.push(card);
  }

  const picked: PracticeCard[] = [];
  const seen = new Set<string>();

  const take = (pool: PracticeCard[]) => {
    for (const card of pool) {
      if (picked.length >= count) break;
      if (seen.has(card.id)) continue;
      picked.push(card);
      seen.add(card.id);
    }
  };

  // Misses always jump the queue.
  take(softShuffle(missDue));
  take(
    pickExpandingPracticeSet(neverSeen, neverSeen.length, {
      excludeIds: [],
      requireTranslation: true,
    }),
  );
  take(
    pickExpandingPracticeSet(otherFresh, otherFresh.length, {
      excludeIds: [],
      requireTranslation: true,
    }),
  );

  const freshLeft = missDue.length + neverSeen.length + otherFresh.length;
  if (picked.length < count && freshLeft === 0) {
    take(
      softShuffle(
        pickExpandingPracticeSet(correctDuePool, correctDuePool.length, {
          excludeIds: [],
          requireTranslation: true,
        }),
      ),
    );
  }

  return picked.slice(0, Math.min(count, picked.length));
}
