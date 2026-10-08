import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { DashboardView } from "@/components/dashboard-view";
import { AutoImportDuo } from "@/components/auto-import-duo";
import { LearnQueuePrefetch } from "@/components/learn-queue-prefetch";
import { buildLearnQueue, fetchLearnSources } from "@/lib/learn-queue";
import { DAILY_FIRE_GOAL } from "@/lib/streak";

export const dynamic = "force-dynamic";

const emptyStreak = { streakDays: 0, todayFires: 0, dailyGoal: DAILY_FIRE_GOAL, todayGoalMet: false };

export default async function DashboardPage() {
  if (!getSupabaseConfig()) return <DashboardView cards={[]} streakStats={emptyStreak} />;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <DashboardView cards={[]} streakStats={emptyStreak} />;

  // One round of parallel queries feeds both the dashboard list and the learn queue cache.
  const { cards, progress, reviewTimestamps } = await fetchLearnSources(supabase, user.id);
  const learnPayload = buildLearnQueue(cards, progress, reviewTimestamps);
  const stateById = new Map(progress.map((item) => [item.card_id, item.state]));

  const dashboardCards = cards.map((card) => ({
    id: card.id,
    target: card.target,
    translation: card.translation,
    example: card.example,
    image_url: card.image_url ?? null,
    created_at: card.created_at,
    state: stateById.get(card.id) || "NEW",
  }));

  const practiceCards = cards.map((card) => ({
    id: card.id,
    target: card.target,
    translation: card.translation,
    example: card.example,
    example_translation: card.example_translation,
  }));

  return (
    <>
      <AutoImportDuo />
      <LearnQueuePrefetch payload={learnPayload} practiceCards={practiceCards} />
      <DashboardView cards={dashboardCards} streakStats={learnPayload.streakStats} />
    </>
  );
}
