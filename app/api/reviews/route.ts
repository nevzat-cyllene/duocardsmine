import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { calculateNextReview, type ReviewResult } from "@/lib/learning/srs";
import { calculateEnglishReview, ENGLISH_DAILY_NEW_LIMIT, studyDay } from "@/lib/learning/english-srs";

export const runtime = "nodejs";
const FIELDS = "state,review_box,due_at,total_reviews,correct_reviews,incorrect_reviews,last_reviewed_at,updated_at";
type Progress = {
  state: string; review_box: number; due_at: string | null; total_reviews: number;
  correct_reviews: number; incorrect_reviews: number; last_reviewed_at: string | null; updated_at: string;
};
type Journal = { before: Progress; after: Progress };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Db = Awaited<ReturnType<typeof createClient>>;

async function progressFor(db: Db, userId: string, cardId: string) {
  const { data, error } = await db.from("card_progress").select(FIELDS).eq("user_id", userId).eq("card_id", cardId).maybeSingle();
  if (error) throw error;
  return data as Progress | null;
}
function sameVersion(a: Progress | null, b: Progress) {
  const version = (stamp: string) => `${Date.parse(stamp)}:${(stamp.match(/\.(\d+)/)?.[1] || "").padEnd(6, "0").slice(3, 6)}`;
  return Boolean(a && a.total_reviews === b.total_reviews && version(a.updated_at) === version(b.updated_at));
}
async function compareAndSet(db: Db, userId: string, cardId: string, before: Progress, after: Progress) {
  const { data, error } = await db.from("card_progress").update(after).eq("user_id", userId).eq("card_id", cardId)
    .eq("updated_at", before.updated_at).eq("total_reviews", before.total_reviews).select(FIELDS).maybeSingle();
  if (error) throw error;
  return data as Progress | null;
}
function receipt(reviewId: string, progress: Progress, applied = true) {
  return NextResponse.json({ reviewId, state: progress.state, reviewBox: progress.review_box, nextDueAt: progress.due_at, applied });
}

/** Each swipe has a stable ID and a server-written before/after journal.
 * Compare-and-set prevents concurrent tabs overwriting progress. Pending journals
 * are replayable after network failure; history is counted only once committed.
 */
export async function POST(request: Request) {
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json();
    if (body.userId && body.userId !== user.id) return NextResponse.json({ error: "Session changed." }, { status: 401 });
    const cardId = typeof body.cardId === "string" ? body.cardId : "";
    const reviewId = typeof body.reviewId === "string" && UUID.test(body.reviewId) ? body.reviewId : "";
    const undo = body.action === "undo";
    const result: ReviewResult | null = body.result === "correct" || body.result === "again" ? body.result : null;
    if (!UUID.test(cardId) || !reviewId || (!undo && !result)) return NextResponse.json({ error: "Invalid review." }, { status: 400 });
    const [cardResult, historyResult, initialProgress] = await Promise.all([
      db.from("cards").select("id,study_language").eq("id", cardId).eq("user_id", user.id).maybeSingle(),
      db.from("reviews").select("card_id,result,response_mode,answer_text").eq("id", reviewId).eq("user_id", user.id).maybeSingle(),
      progressFor(db, user.id, cardId),
    ]);
    let { data: card, error: cardError } = cardResult;
    const legacyLanguage = Boolean(cardError && cardError.code === "42703" && cardError.message.includes("study_language"));
    if (legacyLanguage) {
      const legacy = await db.from("cards").select("id").eq("id", cardId).eq("user_id", user.id).maybeSingle();
      card = legacy.data ? { ...legacy.data, study_language: "en" } : null;
      cardError = legacy.error;
    }
    if (cardError) throw cardError;
    if (!card) return NextResponse.json({ error: "Card not found." }, { status: 404 });
    const { data: existing, error: historyError } = historyResult;
    if (historyError) throw historyError;
    if (existing && (existing.card_id !== cardId || (!undo && existing.result !== result))) return NextResponse.json({ error: "Review ID conflict." }, { status: 409 });
    let progress = initialProgress;
    let journal: Journal;
    if (existing) {
      journal = JSON.parse(existing.answer_text || "null") as Journal;
      if (!journal?.before || !journal.after) return NextResponse.json({ error: "This review cannot be restored." }, { status: 409 });
      if (undo) {
        if (existing.response_mode === "swipe_undone") return receipt(reviewId, journal.before);
        if (!sameVersion(progress, journal.before)) {
          if (!sameVersion(progress, journal.after)) return NextResponse.json({ error: "A newer review exists. Refresh before undoing." }, { status: 409 });
          const restored = await compareAndSet(db, user.id, cardId, journal.after, journal.before);
          if (!restored) return NextResponse.json({ error: "Progress changed. Please refresh." }, { status: 409 });
        }
        const { error } = await db.from("reviews").update({ response_mode: "swipe_undone" }).eq("id", reviewId).eq("user_id", user.id);
        if (error) throw error;
        return receipt(reviewId, journal.before);
      }
      if (existing.response_mode === "swipe_undone") return NextResponse.json({ error: "This review was undone." }, { status: 409 });
      if (existing.response_mode === "swipe") return receipt(reviewId, journal.after);
    } else {
      if (undo) return NextResponse.json({ error: "Review not found." }, { status: 404 });
      if (!progress) {
        const { error } = await db.from("card_progress").insert({ card_id: cardId, user_id: user.id, state: "NEW", review_box: 0 });
        if (error && error.code !== "23505") throw error;
        progress = await progressFor(db, user.id, cardId);
      }
      if (!progress) throw new Error("Missing progress");
      const now = new Date();
      const english = (card.study_language || "en") === "en";
      // Another tab or an old cache can present an already-reviewed card. Reconcile
      // it without advancing the schedule again or trapping the client on an error.
      if (english && progress.due_at && Date.parse(progress.due_at) > now.getTime()) return receipt(reviewId, progress, false);
      if (english && progress.state === "NEW") {
        let introductions = db.from("reviews").select(legacyLanguage ? "card_id,created_at" : "card_id,created_at,cards!inner(study_language)")
          .eq("user_id", user.id).eq("previous_state", "NEW").eq("response_mode", "swipe")
          .gte("created_at", new Date(now.getTime() - 86400000).toISOString());
        if (!legacyLanguage) introductions = introductions.eq("cards.study_language", "en");
        const { data: introduced, error } = await introductions;
        if (error) throw error;
        const introducedRows = (introduced || []) as unknown as Array<{ card_id: string; created_at: string }>;
        const ids = new Set(introducedRows.filter((r) => studyDay(r.created_at) === studyDay(now)).map((r) => r.card_id));
        if (ids.size >= ENGLISH_DAILY_NEW_LIMIT) return NextResponse.json({ error: "Daily new-card goal reached. Due reviews remain available." }, { status: 409 });
      }
      const next = english ? calculateEnglishReview(progress.review_box, result!, now) : calculateNextReview(progress.review_box, result!, now);
      const micros = String(parseInt(reviewId.replace(/-/g, "").slice(-6), 16) % 1000).padStart(3, "0");
      const versionStamp = now.toISOString().replace("Z", `${micros}Z`);
      journal = { before: progress, after: { ...progress, state: next.state, review_box: next.nextBox, due_at: next.dueAt.toISOString(),
        total_reviews: progress.total_reviews + 1, correct_reviews: progress.correct_reviews + (result === "correct" ? 1 : 0),
        incorrect_reviews: progress.incorrect_reviews + (result === "again" ? 1 : 0), last_reviewed_at: now.toISOString(), updated_at: versionStamp } };
      const { error } = await db.from("reviews").insert({ id: reviewId, card_id: cardId, user_id: user.id, result,
        direction: body.direction === "native_to_target" ? "native_to_target" : "target_to_native",
        previous_state: progress.state, new_state: next.state, previous_box: progress.review_box, new_box: next.nextBox,
        next_due_at: next.dueAt.toISOString(), response_mode: "swipe_pending", answer_text: JSON.stringify(journal) });
      if (error) throw error;
    }
    if (!sameVersion(progress, journal.after)) {
      if (!sameVersion(progress, journal.before) && progress) return receipt(reviewId, progress, false);
      const applied = await compareAndSet(db, user.id, cardId, journal.before, journal.after);
      if (!applied) {
        const latest = await progressFor(db, user.id, cardId);
        if (!sameVersion(latest, journal.after) && latest) return receipt(reviewId, latest, false);
      }
    }
    const { error } = await db.from("reviews").update({ response_mode: "swipe" }).eq("id", reviewId).eq("user_id", user.id);
    if (error) throw error;
    return receipt(reviewId, journal.after);
  } catch (error) {
    console.error("review error", error);
    return NextResponse.json({ error: "Review could not be saved. Please retry." }, { status: 500 });
  }
}
