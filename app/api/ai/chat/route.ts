import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    const body = await request.json() as { cardId?: string; message?: string };
    const cardId = body.cardId?.trim();
    const message = body.message?.trim().slice(0, 600);
    if (!cardId || !message) return NextResponse.json({ error: "Kart ve soru gerekli." }, { status: 400 });
    const { data: card, error } = await supabase.from("cards").select("target,translation,definition,example,example_translation,part_of_speech,phonetic,synonyms,collocations,usage_note").eq("id", cardId).eq("user_id", user.id).maybeSingle();
    if (error || !card) return NextResponse.json({ error: "Kart bulunamadı." }, { status: 404 });
    const reply = await groqJson<{ reply: string }>(
      "You are a warm, precise English tutor in a DuoCards-style INFO chat. Prefer clear English answers with short Turkish help when useful. Keep replies concise (about 2-6 sentences). Focus only on the learner's card. Never invent dictionary facts. Return JSON with exactly one key: reply.",
      `Card:\n${JSON.stringify(card)}\n\nLearner question:\n${message}`,
    );
    return NextResponse.json({ reply: reply.reply || "Bu kelimeyi birlikte inceleyelim." });
  } catch (caught) {
    console.error("card tutor error", caught);
    return NextResponse.json({ error: "AI yanıt veremedi." }, { status: 502 });
  }
}
