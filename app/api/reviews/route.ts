import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { calculateNextReview, type ReviewResult } from "@/lib/learning/srs";

export const runtime = "nodejs";

type ProgressRow = {
  state: string;
  review_box: number | null;
  total_reviews: number | null;
  correct_reviews: number | null;
  incorrect_reviews: number | null;
};

async function loadProgress(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cardId: string,
  userId: string,
) {
  const { data, error } = await supabase
    .from("card_progress")
    .select("state,review_box,total_reviews,correct_reviews,incorrect_reviews")
    .eq("card_id", cardId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as ProgressRow | null) ?? null;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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

    // Ensure the card belongs to this user (avoids FK/RLS surprises).
    const { data: owned, error: cardError } = await supabase
      .from("cards")
      .select("id")
      .eq("id", cardId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (cardError) throw cardError;
    if (!owned) {
      return NextResponse.json({ error: "Card not found." }, { status: 404 });
    }

    let progress = await loadProgress(supabase, cardId, user.id);
    if (!progress) {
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
      if (insertError) {
        // Parallel first-review race: row appeared between select and insert.
        if (insertError.code === "23505") {
          progress = await loadProgress(supabase, cardId, user.id);
          if (!progress) throw insertError;
        } else {
          throw insertError;
        }
      } else {
        progress = created as ProgressRow;
      }
    }

    const now = new Date();
    const next = calculateNextReview(progress.review_box || 0, result, now);
    const nextState = next.state;

    const { data: updated, error: updateError } = await supabase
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
      .eq("user_id", user.id)
      .select("state,review_box,due_at")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      throw new Error("Progress update matched no row.");
    }

    // History is best-effort — progress row is the source of truth for SRS.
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
    if (reviewError) {
      console.error("review history insert failed", reviewError);
    }

    return NextResponse.json({
      nextDueAt: updated.due_at || next.dueAt.toISOString(),
      state: updated.state || nextState,
      reviewBox:
        typeof updated.review_box === "number" ? updated.review_box : next.nextBox,
    });
  } catch (error) {
    console.error("review error", error);
    const detail =
      error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message || "")
        : "";
    return NextResponse.json(
      {
        error: "Review kaydedilemedi.",
        detail: detail.slice(0, 240) || undefined,
      },
      { status: 500 },
    );
  }
}
