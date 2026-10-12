import { resolvePlan } from "@/lib/premium";
import { metricBucket, type ProgressLike } from "@/lib/progress-display";
import { tFill, type UiLanguage } from "@/lib/i18n";

/**
 * DuoCards-style FREE limit:
 * - Total cards can be unlimited.
 * - At most 20 cards may sit in the "Öğren / To Learn" bucket at once.
 * - When a card moves to Pratik (waiting) or Öğrenildi, a slot frees and the user can add again.
 */
export const FREE_TO_LEARN_LIMIT = 20;

export type PlanId = "FREE" | "PREMIUM";

export function planFromProfile(
  email: string | null | undefined,
  storedPlan: string | null | undefined,
): PlanId {
  return resolvePlan(email, storedPlan);
}

/** Count cards that still sit in the TO LEARN bucket (needs study). */
export function countToLearn(cards: ProgressLike[], now = Date.now()) {
  return cards.filter((card) => metricBucket(card, now) === "toLearn").length;
}

export function canAddCard(plan: PlanId, toLearnCount: number) {
  if (plan === "PREMIUM") return { ok: true as const };
  if (toLearnCount >= FREE_TO_LEARN_LIMIT) {
    return {
      ok: false as const,
      code: "TO_LEARN_LIMIT" as const,
      limit: FREE_TO_LEARN_LIMIT,
      current: toLearnCount,
    };
  }
  return { ok: true as const, remaining: FREE_TO_LEARN_LIMIT - toLearnCount };
}

export function freeLimitMessage(lang: UiLanguage, limit = FREE_TO_LEARN_LIMIT) {
  // Short — only shown when the free To Learn cap is actually hit.
  return tFill(lang, "freeToLearnLimitShort", { limit });
}
