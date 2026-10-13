import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanId } from "@/lib/plan-limits";

/**
 * Free-tier Kurmanji neural TTS — only counted on manual speaker taps (`bill=1`).
 * Card-flip auto-play and Edge (EN) TTS do not consume this quota.
 */
export const FREE_KU_WEEKLY_LIMIT = 25;
export const FREE_KU_MONTHLY_LIMIT = 80;

const KIND = "ku_tts";

function isoWeekPeriod(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function monthPeriod(d = new Date()) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function readCount(
  supabase: SupabaseClient,
  userId: string,
  period: string,
): Promise<number> {
  const { data } = await supabase
    .from("usage_counters")
    .select("count")
    .eq("user_id", userId)
    .eq("kind", KIND)
    .eq("period", period)
    .maybeSingle();
  return typeof data?.count === "number" ? data.count : 0;
}

export type KuQuotaStatus =
  | { ok: true; plan: PlanId; weekly: number; monthly: number }
  | {
      ok: false;
      plan: PlanId;
      code: "KU_WEEKLY_LIMIT" | "KU_MONTHLY_LIMIT";
      weekly: number;
      monthly: number;
      limit: number;
    };

/** Check free KU caps. Premium always ok. Does not increment. */
export async function checkKuQuota(
  supabase: SupabaseClient,
  userId: string,
  plan: PlanId,
): Promise<KuQuotaStatus> {
  if (plan === "PREMIUM") {
    return { ok: true, plan, weekly: 0, monthly: 0 };
  }
  const weekly = await readCount(supabase, userId, isoWeekPeriod());
  const monthly = await readCount(supabase, userId, monthPeriod());
  if (weekly >= FREE_KU_WEEKLY_LIMIT) {
    return {
      ok: false,
      plan,
      code: "KU_WEEKLY_LIMIT",
      weekly,
      monthly,
      limit: FREE_KU_WEEKLY_LIMIT,
    };
  }
  if (monthly >= FREE_KU_MONTHLY_LIMIT) {
    return {
      ok: false,
      plan,
      code: "KU_MONTHLY_LIMIT",
      weekly,
      monthly,
      limit: FREE_KU_MONTHLY_LIMIT,
    };
  }
  return { ok: true, plan, weekly, monthly };
}

/** Increment after a successful paid (API) Kurmanji synth. Premium no-ops. */
export async function consumeKuQuota(
  supabase: SupabaseClient,
  userId: string,
  plan: PlanId,
) {
  if (plan === "PREMIUM") return;
  const now = new Date().toISOString();
  for (const period of [isoWeekPeriod(), monthPeriod()]) {
    const current = await readCount(supabase, userId, period);
    await supabase.from("usage_counters").upsert(
      {
        user_id: userId,
        kind: KIND,
        period,
        count: current + 1,
        updated_at: now,
      },
      { onConflict: "user_id,kind,period" },
    );
  }
}
