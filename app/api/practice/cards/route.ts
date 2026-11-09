import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_TARGET } from "@/lib/language-boot";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { resolveStudyLanguage } from "@/lib/study-language";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ cards: [] });

  try {
    const url = new URL(request.url);
    const jar = await cookies();
    const preferred =
      url.searchParams.get("lang")
      || url.searchParams.get("study")
      || jar.get(COOKIE_TARGET)?.value
      || null;
    const studyLanguage = await resolveStudyLanguage(supabase, user.id, preferred);
    type CardRow = {
      notes?: string | null;
      id: string;
      target: string;
      translation: string | null;
      example: string | null;
      example_translation: string | null;
      created_at: string;
      updated_at: string;
    };
    type ProgressRow = {
      card_id: string;
      last_reviewed_at: string | null;
      due_at: string | null;
      state: string | null;
      review_box: number | null;
      incorrect_reviews: number | null;
      total_reviews: number | null;
    };

    const [cards, progress] = await Promise.all([
      fetchAllPages<CardRow>(async (from, to) => {
        const res = await supabase
          .from("cards")
          .select("id,target,translation,example,example_translation,notes,created_at,updated_at")
          .eq("user_id", user.id)
          .eq("study_language", studyLanguage)
          .order("created_at", { ascending: false })
          .range(from, to);
        if (res.error && /study_language|column/i.test(res.error.message || "")) {
          const legacy = await supabase
            .from("cards")
            .select("id,target,translation,example,example_translation,notes,created_at,updated_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .range(from, to);
          return { data: (legacy.data as CardRow[] | null) ?? null, error: legacy.error };
        }
        return { data: (res.data as CardRow[] | null) ?? null, error: res.error };
      }),
      fetchAllPages<ProgressRow>(async (from, to) => {
        const res = await supabase
          .from("card_progress")
          .select("card_id,last_reviewed_at,due_at,state,review_box,incorrect_reviews,total_reviews")
          .eq("user_id", user.id)
          .range(from, to);
        return { data: (res.data as ProgressRow[] | null) ?? null, error: res.error };
      }),
    ]);

    const byId = new Map(
      progress.map((row) => [
        row.card_id,
        {
          last_reviewed_at: row.last_reviewed_at ?? null,
          due_at: row.due_at ?? null,
          state: row.state ?? null,
          review_box: typeof row.review_box === "number" ? row.review_box : 0,
          incorrect_reviews:
            typeof row.incorrect_reviews === "number" ? row.incorrect_reviews : 0,
          total_reviews: typeof row.total_reviews === "number" ? row.total_reviews : 0,
        },
      ]),
    );

    const normalized = cards.map((card) => {
      const p = byId.get(card.id);
      return {
        id: card.id,
        target: card.target,
        notes: card.notes,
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
  } catch (error) {
    console.error("practice/cards", error);
    return NextResponse.json({ cards: [], error: "Cards could not be loaded." }, { status: 500 });
  }
}
