import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ cards: [] });

  const [{ data: cards }, { data: progress }] = await Promise.all([
    supabase
      .from("cards")
      .select("id,target,translation,example,example_translation,created_at,updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(500),
    supabase
      .from("card_progress")
      .select("card_id,last_reviewed_at")
      .eq("user_id", user.id),
  ]);

  const reviewedAt = new Map(
    (progress || []).map((row) => [row.card_id as string, row.last_reviewed_at as string | null]),
  );

  const normalized = (cards || []).map((card) => ({
    id: card.id,
    target: card.target,
    translation: card.translation,
    example: card.example,
    example_translation: card.example_translation,
    created_at: card.created_at,
    updated_at: card.updated_at,
    last_reviewed_at: reviewedAt.get(card.id) ?? null,
  }));

  return NextResponse.json({ cards: normalized });
}
