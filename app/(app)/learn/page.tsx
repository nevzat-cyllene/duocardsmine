import { createClient } from "@/lib/supabase/server";
import { LearningSession } from "@/components/learning-session";
import { computeStreakStats, DAILY_FIRE_GOAL } from "@/lib/streak";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: allCards, error: cardsError } = await supabase
    .from("cards")
    .select("id,target,translation,definition,example,example_translation,phonetic,image_url,synonyms,usage_note")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(2000);

  let cards = allCards;
  if (cardsError) {
    cards = (await supabase
      .from("cards")
      .select("id,target,translation,definition,example,example_translation,phonetic")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(2000)).data?.map((card) => ({ ...card, image_url: null, synonyms: [], usage_note: null })) || [];
  }

  const ids = (cards || []).map((item) => item.id);
  const { data: progress } = ids.length
    ? await supabase.from("card_progress").select("card_id,state,review_box,due_at").eq("user_id", user.id)
    : { data: [] };

  const progressById = new Map((progress || []).map((item) => [item.card_id, item]));
  const now = Date.now();

  const queue = (cards || [])
    .filter((card) => {
      const item = progressById.get(card.id);
      if (!item || item.state === "NEW") return true;
      if (item.due_at && new Date(item.due_at).getTime() <= now) return true;
      return false;
    })
    .slice(0, 20)
    .map((card) => ({
      ...card,
      synonyms: Array.isArray(card.synonyms) ? card.synonyms.map(String) : [],
      progress: progressById.get(card.id) || { state: "NEW", review_box: 0, due_at: null },
    }));

  const since = new Date();
  since.setDate(since.getDate() - 90);
  const { data: reviews } = await supabase
    .from("reviews")
    .select("created_at")
    .eq("user_id", user.id)
    .gte("created_at", since.toISOString())
    .limit(5000);
  const streakStats = computeStreakStats((reviews || []).map((row) => row.created_at), DAILY_FIRE_GOAL);

  return <LearningSession initialCards={queue} initialStreak={streakStats} />;
}
