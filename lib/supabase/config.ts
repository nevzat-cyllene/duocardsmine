function readEnv(value: string | undefined) {
  const text = value?.trim();
  return text || undefined;
}

export function getSupabaseConfig() {
  // Static process.env.* reads so Next can inline them in middleware.
  // Supabase's Vercel integration uses both the new publishable name and the legacy anon name.
  const url = readEnv(process.env.SUPABASE_URL) || readEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key =
    readEnv(process.env.SUPABASE_PUBLISHABLE_KEY) ||
    readEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    readEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    readEnv(process.env.SUPABASE_ANON_KEY);
  return url && key ? { url, key } : null;
}

/**
 * The live site publishes its publishable key. Preview deployments are a
 * separate Vercel environment and often do not receive those Production
 * variables, which makes every card request throw "missing environment".
 */
const LIVE_CONFIG_URL = "https://duocardsmine.vercel.app/api/config/supabase";
let previewConfig: { url: string; key: string } | null = null;

export async function resolveSupabaseConfig() {
  const local = getSupabaseConfig();
  if (local) return local;
  if (process.env.VERCEL_ENV !== "preview" || previewConfig) return previewConfig;
  try {
    const response = await fetch(LIVE_CONFIG_URL, { cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as { url?: string; key?: string };
    const url = body.url?.trim();
    const key = body.key?.trim();
    if (!url || !key) return null;
    previewConfig = { url, key };
    return previewConfig;
  } catch {
    return null;
  }
}
