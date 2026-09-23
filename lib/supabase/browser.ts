import { createBrowserClient } from "@supabase/ssr";

export async function createClient() {
  const publicConfig = process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (publicConfig) return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!);
  const response = await fetch("/api/config/supabase");
  if (!response.ok) throw new Error("Supabase environment variables are missing.");
  const config = await response.json() as { url?: string; key?: string };
  if (!config.url || !config.key) throw new Error("Supabase environment variables are missing.");
  return createBrowserClient(config.url, config.key);
}
