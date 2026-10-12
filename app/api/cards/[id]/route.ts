import { NextResponse } from "next/server";
import { isUnsafeExample, sanitizeExamplePair } from "@/lib/example-safety";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

async function currentUser() { const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); return { supabase, user }; }

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { supabase, user } = await currentUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  let example = body.example;
  let exampleTranslation = body.example_translation;
  if (typeof example === "string" && isUnsafeExample(example)) {
    const target = typeof body.target === "string" ? body.target : "";
    const gloss = typeof body.translation === "string" ? body.translation : "";
    const safe = sanitizeExamplePair(example, typeof exampleTranslation === "string" ? exampleTranslation : "", target, gloss);
    example = safe.english;
    exampleTranslation = safe.turkish;
  }
  const allowed = {
    target: body.target,
    translation: body.translation,
    definition: body.definition,
    example,
    example_translation: exampleTranslation,
    notes: body.notes,
    phonetic: body.phonetic,
    image_url: body.image_url,
    part_of_speech: body.part_of_speech,
    usage_note: body.usage_note,
  };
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
