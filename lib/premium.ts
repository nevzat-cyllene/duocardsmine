/** Emails with permanent PREMIUM (never gated). */
export const LIFETIME_PREMIUM_EMAILS = new Set([
  "nevzatkyak5@gmail.com",
]);

export function isLifetimePremium(email: string | null | undefined) {
  if (!email) return false;
  return LIFETIME_PREMIUM_EMAILS.has(email.trim().toLowerCase());
}

export function resolvePlan(
  email: string | null | undefined,
  storedPlan: string | null | undefined,
): "FREE" | "PREMIUM" {
  if (isLifetimePremium(email)) return "PREMIUM";
  const plan = (storedPlan || "FREE").toUpperCase();
  return plan === "PREMIUM" ? "PREMIUM" : "FREE";
}
