import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export function GET() {
  const config = getSupabaseConfig();
  if (!config) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  return NextResponse.json(config, { headers: { "Cache-Control": "no-store" } });
}
