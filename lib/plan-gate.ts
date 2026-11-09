import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canAddCard,
  countToLearn,
  freeLimitMessage,
  planFromProfile,
  type PlanId,
} from "@/lib/plan-limits";
import type { UiLanguage } from "@/lib/i18n";

export async function loadUserPlan(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null,
): Promise<PlanId> {
  const { data, error } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return planFromProfile(email, data?.plan);
}

export async function loadToLearnCount(supabase: SupabaseClient, userId: string) {
  // Only NEW/LEARNING can sit in To Learn — skip LEARNED/KNOWN rows for a faster gate.
  const { data, error } = await supabase
    .from("card_progress")
    .select("state,review_box,due_at")
    .eq("user_id", userId)
    .or("state.eq.NEW,state.eq.LEARNING,state.is.null");
  if (error) throw error;
  return countToLearn(data || []);
}

/** Throws when free To Learn slots (20) are full. Studying existing cards is never gated. */
export async function assertCanAddCard(
  supabase: SupabaseClient,
  userId: string,
  email: string | null | undefined,
  lang: UiLanguage,
) {
  const plan = await loadUserPlan(supabase, userId, email);
  // Premium never hits the free To Learn cap — skip the progress scan.
  if (plan === "PREMIUM") return { plan, toLearn: 0 };
  const toLearn = await loadToLearnCount(supabase, userId);
  const gate = canAddCard(plan, toLearn);
  if (!gate.ok) {
    throw new Error(freeLimitMessage(lang, gate.limit));
  }
  return { plan, toLearn };
}
