/**
 * Temporary trial: skip login UI and auto-sign-in.
 * Keep false so /login is shown. Set true only for local demos.
 * Credentials live only in .env.local / Vercel env (never commit passwords).
 */
export function isAuthBypass() {
  return false;
}

export function bypassCredentials() {
  const email = (process.env.AUTH_BYPASS_EMAIL || process.env.APP_ALLOWED_EMAIL || "").trim();
  const password = process.env.AUTH_BYPASS_PASSWORD || "";
  if (!email || !password) return null;
  return { email, password };
}
