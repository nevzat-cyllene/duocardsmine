import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { resolveSupabaseConfig } from "@/lib/supabase/config";

export async function createClient() {
  const config = await resolveSupabaseConfig();
  if (!config) throw new Error("Supabase environment variables are missing.");
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, { cookies: { getAll: () => cookieStore.getAll(), setAll: (cookiesToSet) => { try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch {} } } });
}
