/**
 * Temporary trial: skip login UI and auto-sign-in until the product is ready.
 * Flip `isAuthBypass` to false when you want the sign-in screen back.
 * Credentials live only in .env.local / Vercel env (never commit passwords).
 */
export function isAuthBypass() {
  return true;
}

export function bypassCredentials() {
  const email = (process.env.AUTH_BYPASS_EMAIL || process.env.APP_ALLOWED_EMAIL || "").trim();
  const password = process.env.AUTH_BYPASS_PASSWORD || "";
  if (!email || !password) return null;
  return { email, password };
}
