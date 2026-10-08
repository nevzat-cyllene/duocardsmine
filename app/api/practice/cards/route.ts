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
      .select("card_id,last_reviewed_at,due_at,state,review_box,incorrect_reviews,total_reviews")
      .eq("user_id", user.id),
  ]);

  const byId = new Map(
    (progress || []).map((row) => [
      row.card_id as string,
      {
        last_reviewed_at: (row.last_reviewed_at as string | null) ?? null,
        due_at: (row.due_at as string | null) ?? null,
        state: (row.state as string | null) ?? null,
        review_box: typeof row.review_box === "number" ? row.review_box : 0,
        incorrect_reviews: typeof row.incorrect_reviews === "number" ? row.incorrect_reviews : 0,
        total_reviews: typeof row.total_reviews === "number" ? row.total_reviews : 0,
      },
    ]),
  );

  const normalized = (cards || []).map((card) => {
    const p = byId.get(card.id);
    return {
      id: card.id,
      target: card.target,
      translation: card.translation,
      example: card.example,
      example_translation: card.example_translation,
      created_at: card.created_at,
      updated_at: card.updated_at,
      last_reviewed_at: p?.last_reviewed_at ?? null,
      due_at: p?.due_at ?? null,
      state: p?.state ?? "NEW",
      review_box: p?.review_box ?? 0,
      incorrect_reviews: p?.incorrect_reviews ?? 0,
      total_reviews: p?.total_reviews ?? 0,
    };
  });

  return NextResponse.json({ cards: normalized });
}
