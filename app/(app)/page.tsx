import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { DashboardView } from "@/components/dashboard-view";
import { AutoImportDuo } from "@/components/auto-import-duo";
import { computeStreakStats, DAILY_FIRE_GOAL } from "@/lib/streak";

export const dynamic = "force-dynamic";

const emptyStreak = { streakDays: 0, todayFires: 0, dailyGoal: DAILY_FIRE_GOAL, todayGoalMet: false };

export default async function DashboardPage() {
  if (!getSupabaseConfig()) return <DashboardView cards={[]} streakStats={emptyStreak} />;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <DashboardView cards={[]} streakStats={emptyStreak} />;

  let { data: cards } = await supabase
    .from("cards")
    .select("id,target,translation,example,image_url,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (!cards) {
    const fallback = await supabase
      .from("cards")
      .select("id,target,translation,example,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(2000);
    cards = (fallback.data || []).map((card) => ({ ...card, image_url: null }));
  }

  const ids = (cards || []).map((card) => card.id);
  const { data: progress } = ids.length
    ? await supabase.from("card_progress").select("card_id,state").eq("user_id", user.id)
    : { data: [] };
  const stateById = new Map((progress || []).map((item) => [item.card_id, item.state]));

  const since = new Date();
  since.setDate(since.getDate() - 90);
  const { data: reviews } = await supabase
    .from("reviews")
    .select("created_at")
    .eq("user_id", user.id)
    .gte("created_at", since.toISOString())
    .limit(5000);
  const streakStats = computeStreakStats((reviews || []).map((row) => row.created_at));

  return (
    <>
      <AutoImportDuo />
      <DashboardView
        cards={(cards || []).map((card) => ({ ...card, state: stateById.get(card.id) || "NEW" }))}
        streakStats={streakStats}
      />
    </>
  );
}
