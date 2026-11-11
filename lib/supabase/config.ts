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
