import { NextResponse } from "next/server";
import { sanitizeCardTextFields } from "@/lib/example-safety";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

async function currentUser() { const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); return { supabase, user }; }

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { supabase, user } = await currentUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  let { data: existing, error: lookupError } = await supabase.from("cards").select("target,study_language").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (lookupError?.code === "42703" && lookupError.message.includes("study_language")) {
    const legacy = await supabase.from("cards").select("target").eq("id", id).eq("user_id", user.id).maybeSingle();
    existing = legacy.data ? { ...legacy.data, study_language: "en" } : null;
    lookupError = legacy.error;
  }
  if (lookupError) return NextResponse.json({ error: "Card could not be loaded." }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Card not found." }, { status: 404 });
  if (typeof body.target === "string" && !body.target.trim()) return NextResponse.json({ error: "Target is required." }, { status: 400 });
  const safe = sanitizeCardTextFields({
    target: typeof body.target === "string" ? body.target : existing.target,
    translation: typeof body.translation === "string" ? body.translation : null,
    definition: typeof body.definition === "string" ? body.definition : null,
    example: typeof body.example === "string" ? body.example : null,
    example_translation: typeof body.example_translation === "string" ? body.example_translation : null,
  }, (existing.study_language || "en") === "en");
  const allowed = {
    updated_at: new Date().toISOString(),
    normalized_target: typeof body.target === "string" ? body.target.trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " ").trim() : undefined,
    target: body.target !== undefined ? safe.target || body.target : undefined,
    translation: body.translation !== undefined ? safe.translation : undefined,
    definition: body.definition !== undefined ? safe.definition : undefined,
    example: body.example !== undefined ? safe.example : undefined,
    example_translation: body.example_translation !== undefined ? safe.example_translation : undefined,
    notes: body.notes,
    phonetic: body.phonetic,
    image_url: body.image_url,
    part_of_speech: body.part_of_speech,
    usage_note: body.usage_note,
  };
  // If only example fields sent but target on card is unsafe, still allow example sanitize via safe.* when provided.
  if (body.target === undefined && body.example !== undefined) {
    allowed.example = safe.example;
    allowed.example_translation = safe.example_translation;
  }
  const cleaned = Object.fromEntries(Object.entries(allowed).filter(([, value]) => value !== undefined));
  const { error } = await supabase.from("cards").update(cleaned).eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Card could not be updated." }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { supabase, user } = await currentUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { error } = await supabase.from("cards").delete().eq("id", id).eq("user_id", user.id); if (error) return NextResponse.json({ error: "Card could not be deleted." }, { status: 400 }); return NextResponse.json({ ok: true });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { supabase, user } = await currentUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json() as { action?: string }; if (body.action !== "reset") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const { error } = await supabase.from("card_progress").update({ state: "NEW", review_box: 0, due_at: null, total_reviews: 0, correct_reviews: 0, incorrect_reviews: 0, last_reviewed_at: null, updated_at: new Date().toISOString() }).eq("card_id", id).eq("user_id", user.id); if (error) return NextResponse.json({ error: "Card could not be reset." }, { status: 400 }); return NextResponse.json({ ok: true });
}
