/** Temporary trial flag — turn off (remove AUTH_BYPASS) when dictionary/app is ready. */
export function isAuthBypass() {
  const value = (process.env.AUTH_BYPASS || "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function bypassCredentials() {
  const email = (process.env.AUTH_BYPASS_EMAIL || process.env.APP_ALLOWED_EMAIL || "").trim();
  const password = process.env.AUTH_BYPASS_PASSWORD || "";
  if (!email || !password) return null;
  return { email, password };
}
