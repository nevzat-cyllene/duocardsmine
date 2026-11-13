import { ENGLISH_DAILY_NEW_LIMIT, ENGLISH_ACTIVE_LIMIT, ENGLISH_INTRO_BATCH, studyDay } from "@/lib/learning/english-srs";
import { continuesThisSitting } from "@/lib/learn-reconcile";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cardTextNeedsHeal, sanitizeCardTextFields } from "@/lib/example-safety";
import { computeStreakStats, DAILY_FIRE_GOAL } from "@/lib/streak";
import type { LearnCard, LearnProgress, LearnQueuePayload } from "@/lib/learn-types";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { normalizeStudyLanguage, resolveStudyLanguage } from "@/lib/study-language";

/** Hard cap for due backlog + NEW intro combined. */
export const LEARN_QUEUE_SIZE = 500;
/** How many brand-new cards to introduce per queue fill. */
export const ACTIVE_LEARN_SET_SIZE = 20;
export const LEARN_CARD_FIELDS =
  "id,target,translation,definition,example,example_translation,phonetic,image_url,synonyms,usage_note,notes,study_language,created_at";
const LEGACY_CARD_FIELDS =
  "id,target,translation,definition,example,example_translation,phonetic,created_at";

export type RawCard = {
  notes?: string | null;
  id: string;
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  phonetic: string | null;
  image_url?: string | null;
  synonyms?: unknown;
  usage_note?: string | null;
  study_language?: string | null;
  created_at: string;
};

function safeCardFields(card: RawCard) {
  return sanitizeCardTextFields({
    target: card.target,
    translation: card.translation,
    definition: card.definition,
    example: card.example,
    example_translation: card.example_translation,
  }, (card.study_language || "en") === "en");
}

export type RawProgress = {
  card_id: string;
  state: string;
  review_box: number | null;
  due_at: string | null;
  incorrect_reviews?: number | null;
  correct_reviews?: number | null;
  total_reviews?: number | null;
  last_reviewed_at?: string | null;
};

/** Recent left-swipe — park at the end of the active set, not the front. */
const AGAIN_TAIL_MS = 3 * 60 * 1000;

function isRecentAgain(item: RawProgress | undefined, nowMs: number) {
  if (!item || item.state !== "LEARNING") return false;
  if ((item.incorrect_reviews || 0) <= 0) return false;
  const reviewed = item.last_reviewed_at ? new Date(item.last_reviewed_at).getTime() : 0;
  if (!reviewed) return false;
  return nowMs - reviewed <= AGAIN_TAIL_MS;
}

function learnUrgency(item: RawProgress | undefined, createdAt: string, nowMs: number) {
  if (!item || item.state === "NEW") return 50_000_000 + (Date.parse(createdAt || "") || 0);
  const dueMs = item.due_at ? new Date(item.due_at).getTime() : Number.POSITIVE_INFINITY;
  const due = dueMs <= nowMs || !item.due_at;
  // Missed cards stay in the queue but after the rest of the active set.
  if (due && isRecentAgain(item, nowMs)) {
    return 10_000_000 + (item.last_reviewed_at ? new Date(item.last_reviewed_at).getTime() : 0);
  }
  if (due) return 100_000_000 + (nowMs - (Number.isFinite(dueMs) ? dueMs : nowMs));
  const reviewed = item.last_reviewed_at ? new Date(item.last_reviewed_at).getTime() : 0;
  return reviewed;
}

/** After left-swipe "again": show the rest of the batch first, then the missed one. */
export const AGAIN_REQUEUE_OFFSET = ACTIVE_LEARN_SET_SIZE;

function progressState(item: RawProgress | undefined) {
  return (item?.state || "NEW").toUpperCase();
}

function isLearnedState(state: string) {
  return state === "LEARNED" || state === "KNOWN";
}

function isNewCard(item: RawProgress | undefined) {
  return !item || progressState(item) === "NEW";
}

/**
 * English cards are introduced as stable groups of 20. A group graduates from
 * its initial loop once every member reaches box 3 (90s + 30m checks passed).
 * Later 12h/2d/etc. reviews remain ordinary due reviews.
 */
export function selectEnglishIntroCohort(
  progressById: Map<string, RawProgress>,
  reviewStamps: Array<{ card_id?: string; previous_state?: string | null; created_at: string }>,
  validCardIds: Set<string>,
  size = ENGLISH_ACTIVE_LIMIT,
) {
  const introduced = [...reviewStamps]
    .filter((row) => row.previous_state === "NEW" && row.card_id && validCardIds.has(row.card_id))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const row of introduced) {
    const id = row.card_id!;
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  if (!unique.length) return { ids: new Set<string>(), open: false, slots: size };
  const start = Math.floor((unique.length - 1) / size) * size;
  const ids = unique.slice(start, start + size);
  const graduated = ids.length === size && ids.every((id) => {
    const progress = progressById.get(id);
    const state = progressState(progress);
    return isLearnedState(state) || (progress?.review_box || 0) >= 3;
  });
  return {
    ids: new Set(ids),
    open: !graduated,
    slots: graduated ? 0 : Math.max(0, size - ids.length),
  };
}

/** Due / again / reset — any batch, no intro cap. */
export function isDueForLearn(item: RawProgress | undefined, nowMs: number) {
  if (isNewCard(item)) return false;
  const state = progressState(item);
  if (isLearnedState(state)) return false;
  // Box 0 is still "to learn" (a miss or a reset). A future due_at must not hide it.
  if ((item?.review_box || 0) <= 0) return true;
  if (!item?.due_at) return true;
  return new Date(item.due_at).getTime() <= nowMs;
}

/** Newest NEW cards to introduce this fill (waiting LEARNING cards are skipped). */
export function selectNewLearnBatch(
  cards: RawCard[],
  progressById: Map<string, RawProgress>,
  size = ACTIVE_LEARN_SET_SIZE,
): RawCard[] {
  return [...cards]
    .filter((card) => isNewCard(progressById.get(card.id)))
    .sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0))
    .slice(0, size);
}

/** @deprecated Prefer selectNewLearnBatch — kept for any external imports. */
export function selectActiveLearnSet(
  cards: RawCard[],
  progressById: Map<string, RawProgress>,
  size = ACTIVE_LEARN_SET_SIZE,
): RawCard[] {
  return selectNewLearnBatch(cards, progressById, size);
}

/** Insert `card` so it becomes the Nth upcoming card (1-based). Fewer left → append. */
export function requeueAgainCard<T extends { id: string }>(
  remaining: T[],
  card: T,
  offset = AGAIN_REQUEUE_OFFSET,
): T[] {
  const without = remaining.filter((item) => item.id !== card.id);
  const at = Math.min(Math.max(0, offset - 1), without.length);
  return [...without.slice(0, at), card, ...without.slice(at)];
}

function toLearnCard(card: RawCard, item: RawProgress | undefined): LearnCard {
  const cardProgress: LearnProgress = item
    ? { state: item.state, review_box: item.review_box || 0, due_at: item.due_at }
    : { state: "NEW", review_box: 0, due_at: null };
  const safe = safeCardFields(card);
  return {
    id: card.id,
    notes: card.notes,
    study_language: card.study_language || "en",
    target: safe.target,
    translation: safe.translation,
    definition: safe.definition ?? card.definition,
    example: safe.example,
    example_translation: safe.example_translation,
    phonetic: card.phonetic,
    image_url: card.image_url ?? null,
    synonyms: Array.isArray(card.synonyms) ? card.synonyms.map(String) : [],
    usage_note: card.usage_note ?? null,
    progress: cardProgress,
  };
}

/**
 * Due/again cards from any batch first (uncapped by intro size),
 * then up to ACTIVE_LEARN_SET_SIZE brand-new cards.
 */
export function buildLearnQueue(
  cards: RawCard[],
  progress: RawProgress[],
  reviewTimestamps: string[],
  now = new Date(),
  reviewStamps: Array<{ card_id?: string; previous_state?: string | null; created_at: string }> = [],
  studyLanguage = "en",
): LearnQueuePayload {
  const progressById = new Map(progress.map((item) => [item.card_id, item]));
  const nowMs = now.getTime();

  const english = studyLanguage === "en";
  const cardIds = new Set(cards.map((card) => card.id));
  const cohort = english
    ? selectEnglishIntroCohort(progressById, reviewStamps, cardIds)
    : { ids: new Set<string>(), open: false, slots: ACTIVE_LEARN_SET_SIZE };
  const introducedToday = new Set(reviewStamps.filter((row) => row.previous_state === "NEW" && row.card_id && cardIds.has(row.card_id) && studyDay(row.created_at) === studyDay(now)).map((row) => row.card_id));
  const newRemaining = Math.max(0, ENGLISH_DAILY_NEW_LIMIT - introducedToday.size);
  const dueCards = cards
    .filter((card) => {
      const p = progressById.get(card.id);
      if (english && p?.state === "LEARNED") return Boolean(p.due_at && Date.parse(p.due_at) <= nowMs);
      // A NEW card with a due time that already passed is ready. It still counts
      // toward today's new-card budget, so a full day does not sneak it in.
      if (english && isNewCard(p) && p?.due_at && Date.parse(p.due_at) <= nowMs) return newRemaining > 0;
      return isDueForLearn(p, nowMs);
    })
    .sort(
      (a, b) =>
        english
          ? (Number(cohort.ids.has(b.id)) - Number(cohort.ids.has(a.id)))
            || (Date.parse(progressById.get(a.id)?.due_at || "") || 0) - (Date.parse(progressById.get(b.id)?.due_at || "") || 0)
          : learnUrgency(progressById.get(b.id), b.created_at, nowMs) - learnUrgency(progressById.get(a.id), a.created_at, nowMs),
    );

  const futureDueAt = cards
    .map((card) => progressById.get(card.id))
    .filter((p) => p && p.state !== "KNOWN" && p.due_at && Date.parse(p.due_at) > nowMs)
    .map((p) => p!.due_at!)
    .sort();
  const nextDueAt = futureDueAt[0] || null;
  // A full cohort that is not due, and not about to return in this sitting,
  // must not leave today's remaining new words unstudyable.
  const cohortIdle = dueCards.length === 0 && !continuesThisSitting(nextDueAt, nowMs);
  let introSize = english
    ? Math.min(ENGLISH_INTRO_BATCH, newRemaining, cohort.open ? cohort.slots : ENGLISH_ACTIVE_LIMIT)
    : ACTIVE_LEARN_SET_SIZE;
  if (english && cohortIdle && introSize === 0 && newRemaining > 0) {
    introSize = Math.min(ENGLISH_INTRO_BATCH, newRemaining);
  }
  const newBatch = selectNewLearnBatch(cards, progressById, introSize);
  const dueIds = new Set(dueCards.map((card) => card.id));
  const ordered = [...dueCards, ...newBatch.filter((card) => !dueIds.has(card.id))].slice(
    0,
    english ? ENGLISH_ACTIVE_LIMIT : LEARN_QUEUE_SIZE,
  );
  const queue = ordered.map((card) => toLearnCard(card, progressById.get(card.id)));

  return {
    nextDueAt,
    newRemaining: english ? newRemaining : undefined,
    queue,
    streakStats: computeStreakStats(reviewTimestamps, DAILY_FIRE_GOAL, now),
    fetchedAt: nowMs,
  };
}

export async function fetchLearnSources(supabase: SupabaseClient, userId: string) {
  const since = new Date();
  since.setDate(since.getDate() - 90);

  async function loadCards(fields: string): Promise<RawCard[]> {
    return fetchAllPages<RawCard>(async (from, to) => {
      const res = await supabase
        .from("cards")
        .select(fields)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(from, to);
      return { data: (res.data as RawCard[] | null) ?? null, error: res.error };
    });
  }

  let cards: RawCard[];
  try {
    cards = await loadCards(LEARN_CARD_FIELDS);
  } catch (error) {
    const missingLanguage = /study_language/.test(String((error as { message?: string })?.message || error));
    const legacy = await loadCards(missingLanguage ? LEARN_CARD_FIELDS.replace(",study_language", "") : LEGACY_CARD_FIELDS);
    cards = legacy.map((card) => ({
      ...card,
      image_url: card.image_url ?? null,
      synonyms: card.synonyms ?? [],
      usage_note: card.usage_note ?? null,
      study_language: "en",
    }));
  }

  const [progress, reviewRows] = await Promise.all([
    fetchAllPages<RawProgress>(async (from, to) => {
      const res = await supabase
        .from("card_progress")
        .select(
          "card_id,state,review_box,due_at,incorrect_reviews,correct_reviews,total_reviews,last_reviewed_at",
        )
        .eq("user_id", userId)
        .range(from, to);
      return { data: (res.data as RawProgress[] | null) ?? null, error: res.error };
    }),
    fetchAllPages<{ created_at: string; result?: string | null; card_id?: string; previous_state?: string | null }>(async (from, to) => {
      const res = await supabase
        .from("reviews")
        .select("created_at,result,card_id,previous_state")
        .eq("response_mode", "swipe")
        .eq("user_id", userId)
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .range(from, to);
      return {
        data: (res.data as Array<{ created_at: string; result?: string | null; card_id?: string; previous_state?: string | null }> | null) ?? null,
        error: res.error,
      };
    }),
  ]);

  return {
    cards,
    progress,
    reviewTimestamps: reviewRows.map((row) => row.created_at),
    reviewStamps: reviewRows,
  };
}

function cardStudyLang(card: RawCard) {
  return normalizeStudyLanguage(card.study_language) || "en";
}

const KU_TARGET_CHARS = /[êîûçşÊÎÛÇŞ]/;
const EN_HEADWORD = /\b(the|and|you|your|was|were|have|has|will|would|could|should|about|with|from|this|that|what|when|where|who|how|not|but|can|are|is|was|been|being|they|their|there|here|hello|thanks|please|good|night|morning)\b/i;

/** Cards saved before study_language was set often stayed at default "en". */
function likelyStudyLanguageTarget(target: string, want: string) {
  const text = target.trim();
  if (!text || want === "en") return want === "en";
  if (want === "ku") {
    if (KU_TARGET_CHARS.test(text)) return true;
    if (EN_HEADWORD.test(text)) return false;
    // Latin Kurmanji verbs often end in -tin / -in (guhertin, axaftin…).
    if (/^[a-zçêîşû]+(?:tin|in|kirin|bûn|dan|xistin)$/i.test(text)) return true;
    // Short single Latin tokens (gog, mal, dest) are often KU when study is ku.
    if (/^[a-zçêîşû]{2,12}$/i.test(text) && !/\s/.test(text)) return true;
    return false;
  }
  return false;
}

function isRecentlyCreated(createdAt: string, withinMs = 1000 * 60 * 60 * 24 * 7) {
  const ms = Date.parse(createdAt || "");
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= withinMs;
}

async function relinkLegacyStudyCards(
  supabase: SupabaseClient,
  userId: string,
  cards: RawCard[],
  studyLanguage: string,
  progress: RawProgress[],
) {
  const want = normalizeStudyLanguage(studyLanguage) || "en";
  if (want === "en") return [];
  const progressById = new Map(progress.map((row) => [row.card_id, row]));
  const fixable = cards.filter((card) => {
    if (cardStudyLang(card) === want) return false;
    const prog = progressById.get(card.id);
    if (!prog) return false;
    // Heuristic match OR brand-new/NEW mis-tagged cards (common after insert race).
    if (likelyStudyLanguageTarget(card.target, want)) return true;
    if (want === "ku" && (prog.state === "NEW" || isRecentlyCreated(card.created_at))) {
      return !EN_HEADWORD.test(card.target);
    }
    return false;
  });
  if (!fixable.length) return [];
  await Promise.all(
    fixable.map((card) =>
      supabase
        .from("cards")
        .update({ study_language: want })
        .eq("id", card.id)
        .eq("user_id", userId),
    ),
  );
  return fixable.map((card) => ({ ...card, study_language: want }));
}

/**
 * Learn/practice only cards for the active study language.
 * Legacy rows without a usable study_language are treated as "en" (migration default).
 */
export function filterCardsByStudyLanguage(cards: RawCard[], studyLanguage: string) {
  const want = normalizeStudyLanguage(studyLanguage) || "en";
  return cards.filter((card) => cardStudyLang(card) === want);
}

export async function scopeCardsForStudyLanguage(
  supabase: SupabaseClient,
  userId: string,
  cards: RawCard[],
  progress: RawProgress[],
  studyLanguage: string,
) {
  let scoped = filterCardsByStudyLanguage(cards, studyLanguage);
  if (scoped.length === 0 && studyLanguage !== "en") {
    const relinked = await relinkLegacyStudyCards(supabase, userId, cards, studyLanguage, progress);
    if (relinked.length) {
      const byId = new Map(relinked.map((card) => [card.id, card]));
      const merged = cards.map((card) => byId.get(card.id) || card);
      scoped = filterCardsByStudyLanguage(merged, studyLanguage);
    }
  }
  return scoped;
}

export async function loadLearnQueue(
  supabase: SupabaseClient,
  userId: string,
  preferredStudyLanguage?: string | null,
): Promise<LearnQueuePayload> {
  const [{ cards, progress, reviewTimestamps, reviewStamps }, studyLanguage] = await Promise.all([
    fetchLearnSources(supabase, userId),
    resolveStudyLanguage(supabase, userId, preferredStudyLanguage),
  ]);
  const scoped = await scopeCardsForStudyLanguage(supabase, userId, cards, progress, studyLanguage);
  // Persist classroom-safe rewrites (target / translation / examples).
  const heals = scoped
    .map((card) => {
      const safe = safeCardFields(card);
      if (!cardTextNeedsHeal(card, safe)) return null;
      return {
        id: card.id,
        target: safe.target,
        translation: safe.translation,
        definition: safe.definition ?? card.definition,
        example: safe.example,
        example_translation: safe.example_translation,
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    target: string;
    translation: string | null;
    definition: string | null;
    example: string | null;
    example_translation: string | null;
  }>;
  if (heals.length) {
    void Promise.all(
      heals.map((row) =>
        supabase
          .from("cards")
          .update({
            target: row.target,
            translation: row.translation,
            definition: row.definition,
            example: row.example,
            example_translation: row.example_translation,
          })
          .eq("id", row.id)
          .eq("user_id", userId),
      ),
    );
  }
  const payload = buildLearnQueue(scoped, progress, reviewTimestamps, new Date(), reviewStamps, studyLanguage);
  return { ...payload, studyLanguage, userId };
}
