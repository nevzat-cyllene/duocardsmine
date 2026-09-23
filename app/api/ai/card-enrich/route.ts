import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    const body = await request.json() as { target?: unknown };
    const target = typeof body.target === "string" ? body.target.trim() : "";
    if (!target || target.length > 120) return NextResponse.json({ error: "Geçerli bir kelime veya ifade gir." }, { status: 400 });
    const { data: profile } = await supabase.from("profiles").select("native_language,target_language,cefr_level").eq("id", user.id).maybeSingle();
    const nativeLanguage = profile?.native_language || "tr";
    const targetLanguage = profile?.target_language || "en";
    const level = profile?.cefr_level || "B1";
    const system = `You are a careful bilingual dictionary and language tutor. Return ONLY valid JSON. The learner's native language is ${nativeLanguage}; target language is ${targetLanguage}; CEFR level is ${level}. Explain the target word in both the target and native languages. Do not invent meanings. Provide exactly three natural example sentences when possible. JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples (array of exactly 3 objects with english and turkish), synonyms (array), collocations (array), usageNote, usageNoteTurkish, cefrLevel.`;
    const result = await groqJson<EnrichedWord>(system, `Analyze this ${targetLanguage} word or phrase: ${target}`);
    return NextResponse.json(normalizeEnrichedWord(result, target));
  } catch (error) {
    console.error("card-enrich error", error);
    return NextResponse.json({ error: "AI kelime açıklamasını oluşturamadı. Groq ayarlarını ve bağlantıyı kontrol et." }, { status: 502 });
  }
}
