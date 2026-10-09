import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { calculateNextReview, type ReviewResult } from "@/lib/learning/srs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = (await request.json()) as {
      cardId?: unknown;
      result?: unknown;
      direction?: unknown;
    };
    const cardId = typeof body.cardId === "string" ? body.cardId : "";
    const result =
      body.result === "correct" || body.result === "again"
        ? (body.result as ReviewResult)
        : null;
    if (!cardId || !result) {
      return NextResponse.json({ error: "Geçersiz review isteği." }, { status: 400 });
    }

    const { data: existing, error: progressError } = await supabase
      .from("card_progress")
      .select("state,review_box,total_reviews,correct_reviews,incorrect_reviews")
      .eq("card_id", cardId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (progressError) throw progressError;

    let progress = existing;
    if (!progress) {
      // Card shown as NEW on home without a row — create then review.
      const { data: created, error: insertError } = await supabase
        .from("card_progress")
        .insert({
          card_id: cardId,
          user_id: user.id,
          state: "NEW",
          review_box: 0,
        })
        .select("state,review_box,total_reviews,correct_reviews,incorrect_reviews")
        .single();
      if (insertError) throw insertError;
      progress = created;
    }

    const now = new Date();
    const next = calculateNextReview(progress.review_box || 0, result, now);
    const nextState =
      result === "correct" && next.nextBox >= 7 ? "LEARNED" : "LEARNING";

    const { error: updateError } = await supabase
      .from("card_progress")
      .update({
        state: nextState,
        review_box: next.nextBox,
        due_at: next.dueAt.toISOString(),
        total_reviews: (progress.total_reviews || 0) + 1,
        correct_reviews:
          (progress.correct_reviews || 0) + (result === "correct" ? 1 : 0),
        incorrect_reviews:
          (progress.incorrect_reviews || 0) + (result === "again" ? 1 : 0),
        last_reviewed_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq("card_id", cardId)
      .eq("user_id", user.id);
    if (updateError) throw updateError;

    const { error: reviewError } = await supabase.from("reviews").insert({
      card_id: cardId,
      user_id: user.id,
      result,
      direction:
        body.direction === "native_to_target"
          ? "native_to_target"
          : "target_to_native",
      previous_state: progress.state,
      new_state: nextState,
      previous_box: progress.review_box,
      new_box: next.nextBox,
      next_due_at: next.dueAt.toISOString(),
      response_mode: "swipe",
    });
    if (reviewError) throw reviewError;

    return NextResponse.json({
      nextDueAt: next.dueAt.toISOString(),
      state: nextState,
      reviewBox: next.nextBox,
    });
  } catch (error) {
    console.error("review error", error);
    return NextResponse.json({ error: "Review kaydedilemedi." }, { status: 500 });
  }
}
