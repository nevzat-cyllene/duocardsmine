import type { SupabaseClient } from "@supabase/supabase-js";
import { buildActivityStats } from "@/lib/activity-stats";
import type { HomePayload } from "@/lib/home-types";
import {
  buildLearnQueue,
  fetchLearnSources,
  scopeCardsForStudyLanguage,
} from "@/lib/learn-queue";
import { DAILY_FIRE_GOAL } from "@/lib/streak";
import { resolveStudyLanguage } from "@/lib/study-language";

export async function loadHomePayload(
  supabase: SupabaseClient,
  userId: string,
  preferredStudyLanguage?: string | null,
): Promise<HomePayload> {
  const [{ cards, progress, reviewTimestamps, reviewStamps }, studyLanguage] = await Promise.all([
    fetchLearnSources(supabase, userId),
    resolveStudyLanguage(supabase, userId, preferredStudyLanguage),
  ]);
  const studyCards = await scopeCardsForStudyLanguage(supabase, userId, cards, progress, studyLanguage);
  const learn = {
    userId,
    ...buildLearnQueue(studyCards, progress, reviewTimestamps, new Date(), reviewStamps, studyLanguage),
    studyLanguage,
  };
  const progressById = new Map(progress.map((item) => [item.card_id, item]));

  const totalXp = progress.reduce((sum, row) => {
    if (typeof row.correct_reviews === "number") return sum + row.correct_reviews;
    return sum + (typeof row.total_reviews === "number" ? row.total_reviews : 0);
  }, 0);

  const activityStats = buildActivityStats({
    reviewStamps,
    cardCreatedAts: cards.map((card) => card.created_at),
    totalXp,
    streakDays: learn.streakStats.streakDays,
  });

  // My Cards shows every language the user ever entered.
  const dashboardCards = cards.map((card) => {
    const p = progressById.get(card.id);
    return {
      id: card.id,
      target: card.target,
      translation: card.translation,
      example: card.example,
      image_url: card.image_url ?? null,
      created_at: card.created_at,
      state: p?.state || "NEW",
      review_box: p?.review_box ?? 0,
      due_at: p?.due_at ?? null,
      study_language: card.study_language ?? null,
    };
  });

  // Practice / learn follow the current target language only.
  const practiceCards = studyCards.map((card) => {
    const p = progressById.get(card.id);
    return {
      id: card.id,
      target: card.target,
      translation: card.translation,
      example: card.example,
      example_translation: card.example_translation,
      notes: card.notes,
      last_reviewed_at: p?.last_reviewed_at ?? null,
      due_at: p?.due_at ?? null,
      state: p?.state || "NEW",
      review_box: p?.review_box ?? 0,
      incorrect_reviews: p?.incorrect_reviews ?? 0,
      total_reviews: p?.total_reviews ?? 0,
      updated_at: undefined as string | undefined,
      created_at: card.created_at,
    };
  });

  return {
    cards: dashboardCards,
    streakStats: learn.streakStats,
    activityStats,
    learn,
    practiceCards,
    fetchedAt: Date.now(),
    studyLanguage,
  };
}

export function emptyHomePayload(): HomePayload {
  return {
    cards: [],
    streakStats: {
      streakDays: 0,
      todayFires: 0,
      dailyGoal: DAILY_FIRE_GOAL,
      todayGoalMet: false,
    },
    activityStats: buildActivityStats({
      reviewStamps: [],
      cardCreatedAts: [],
      totalXp: 0,
      streakDays: 0,
    }),
    learn: {
      queue: [],
      streakStats: {
        streakDays: 0,
        todayFires: 0,
        dailyGoal: DAILY_FIRE_GOAL,
        todayGoalMet: false,
      },
      fetchedAt: Date.now(),
    },
    practiceCards: [],
    fetchedAt: Date.now(),
  };
}
