import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ cards: [] });

  const { data: cards } = await supabase
    .from("cards")
    .select("id,target,translation,example,example_translation")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(500);

  return NextResponse.json({ cards: cards || [] });
}
