import { createClient } from "@/lib/supabase/server";
import { LearningSession } from "@/components/learning-session";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: allCards, error: cardsError } = await supabase.from("cards").select("id,target,translation,definition,example,example_translation,phonetic,image_url").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  let cards = allCards;
  if (cardsError) {
    cards = (await supabase.from("cards").select("id,target,translation,definition,example,example_translation,phonetic").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100)).data?.map((card) => ({ ...card, image_url: null })) || [];
  }
  const ids = (cards || []).map((item) => item.id);
  const { data: progress } = ids.length ? await supabase.from("card_progress").select("card_id,state,review_box,due_at").eq("user_id", user.id).in("card_id", ids).or(`due_at.is.null,due_at.lte.${new Date().toISOString()}`).order("due_at", { ascending: true, nullsFirst: true }).limit(20) : { data: [] };
  const progressById = new Map((progress || []).map((item) => [item.card_id, item]));
  const queue = (cards || []).filter((card) => !progressById.has(card.id) || progressById.get(card.id)?.state === "NEW" || progressById.get(card.id)?.due_at).slice(0, 20).map((card) => ({ ...card, progress: progressById.get(card.id) || { state: "NEW", review_box: 0, due_at: null } }));
  return <LearningSession initialCards={queue} />;
}
