import { createBrowserClient } from "@supabase/ssr";

export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
  if (url && key) return createBrowserClient(url, key);
  const response = await fetch("/api/config/supabase");
  if (!response.ok) throw new Error("Supabase environment variables are missing.");
  const config = await response.json() as { url?: string; key?: string };
  if (!config.url || !config.key) throw new Error("Supabase environment variables are missing.");
  return createBrowserClient(config.url, config.key);
}
