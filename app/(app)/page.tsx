import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { DashboardView } from "@/components/dashboard-view";
import { AutoImportDuo } from "@/components/auto-import-duo";
import { LearnQueuePrefetch } from "@/components/learn-queue-prefetch";
import { buildActivityStats } from "@/lib/activity-stats";
import { buildLearnQueue, fetchLearnSources } from "@/lib/learn-queue";
import { DAILY_FIRE_GOAL } from "@/lib/streak";

export const dynamic = "force-dynamic";

const emptyStreak = { streakDays: 0, todayFires: 0, dailyGoal: DAILY_FIRE_GOAL, todayGoalMet: false };
const emptyActivity = buildActivityStats({
  reviewStamps: [],
  cardCreatedAts: [],
  totalXp: 0,
  streakDays: 0,
});

export default async function DashboardPage() {
  if (!getSupabaseConfig()) {
    return <DashboardView cards={[]} streakStats={emptyStreak} activityStats={emptyActivity} />;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return <DashboardView cards={[]} streakStats={emptyStreak} activityStats={emptyActivity} />;
  }

  // One round of parallel queries feeds both the dashboard list and the learn queue cache.
  const { cards, progress, reviewTimestamps, reviewStamps } = await fetchLearnSources(
    supabase,
    user.id,
  );
  const learnPayload = buildLearnQueue(cards, progress, reviewTimestamps);
  const progressById = new Map(progress.map((item) => [item.card_id, item]));

  const totalXp = progress.reduce((sum, row) => {
    if (typeof row.correct_reviews === "number") return sum + row.correct_reviews;
    return sum + (typeof row.total_reviews === "number" ? row.total_reviews : 0);
  }, 0);

  const activityStats = buildActivityStats({
    reviewStamps,
    cardCreatedAts: cards.map((card) => card.created_at),
    totalXp,
    streakDays: learnPayload.streakStats.streakDays,
  });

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
    };
  });

  const practiceCards = cards.map((card) => {
    const p = progressById.get(card.id);
    return {
      id: card.id,
      target: card.target,
      translation: card.translation,
      example: card.example,
      example_translation: card.example_translation,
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

  return (
    <>
      <AutoImportDuo />
      <LearnQueuePrefetch payload={learnPayload} practiceCards={practiceCards} />
      <DashboardView
        cards={dashboardCards}
        streakStats={learnPayload.streakStats}
        activityStats={activityStats}
      />
    </>
  );
}
