import { NextResponse } from "next/server";
import { resolveSupabaseConfig } from "@/lib/supabase/config";

export async function GET() {
  const config = await resolveSupabaseConfig();
  if (!config) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  return NextResponse.json(config, { headers: { "Cache-Control": "no-store" } });
}
