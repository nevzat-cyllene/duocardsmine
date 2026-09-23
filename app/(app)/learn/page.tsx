import { createClient } from "@/lib/supabase/server";
import { LearningSession } from "@/components/learning-session";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: progress } = await supabase.from("card_progress").select("card_id,state,review_box,due_at").eq("user_id", user.id).or(`due_at.is.null,due_at.lte.${new Date().toISOString()}`).order("due_at", { ascending: true, nullsFirst: true }).limit(20);
  const ids = (progress || []).map((item) => item.card_id);
  let cards = ids.length ? (await supabase.from("cards").select("id,target,translation,definition,example,example_translation,phonetic,image_url").in("id", ids)).data : [];
  if (ids.length && !cards) { cards = ((await supabase.from("cards").select("id,target,translation,definition,example,example_translation,phonetic").in("id", ids)).data || []).map((card) => ({ ...card, image_url: null })); }
  const progressById = new Map((progress || []).map((item) => [item.card_id, item]));
  const queue = (cards || []).map((card) => ({ ...card, progress: progressById.get(card.id) || null }));
  return <LearningSession initialCards={queue} />;
}
