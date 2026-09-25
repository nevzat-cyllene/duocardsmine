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
    const system = [
      "You are a careful bilingual dictionary and language tutor. Return ONLY valid JSON.",
      `The learner's native language is ${nativeLanguage}; target language is ${targetLanguage}; CEFR level is ${level}.`,
      "Explain the target word in both the target and native languages. Do not invent meanings.",
      "examples: exactly 3 objects { english, turkish }. Each english sentence must be a complete, natural sentence of 12-20 words",
      "set in a realistic, specific situation (school, work, news, travel, family, daily life), at B1-B2 difficulty,",
      "and must contain the target exactly as written. Vary the structure across the three: one with a time or condition clause",
      "(When/As soon as/If...), one reported or passive, one instruction or advice. Never produce trivial sentences like 'I like X.' or 'This is X.'",
      "Reference quality: \"When the storm started, the teacher told the students to take cover under their desks.\"",
      "The turkish field is a faithful, natural Turkish translation of that sentence.",
      "imageScene: REQUIRED. ONE concrete mnemonic visual (10–18 words) that makes THIS word's exact meaning obvious at a glance — like WordUp/DuoCards flashcard art.",
      "It must depict ONLY the core sense of the word; never a secondary meaning, never a random object, never abstract blobs.",
      "Formula: who/what + clear action or state that = the definition. Examples:",
      "culprit → \"guilty person in handcuffs looking down as a detective points at them\";",
      "stature → \"person standing next to a tall yellow measuring ruler comparing height\";",
      "take cover → \"students ducking under wooden school desks during a storm\";",
      "despise → \"person turning away in disgust from a plate of spoiled food\";",
      "bullshit with → \"person waving hands while telling an obvious exaggerated lie to a friend\".",
      "No style words, no text/letters/logos in the scene description.",
      "Never put letters, words, logos, or UI in the scene. Never invent an unrelated object.",
      "phonetic: ALWAYS return an empty string \"\". IPA is filled by a real dictionary lookup — never invent pronunciation.",
      "JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples, synonyms (array), collocations (array), usageNote, usageNoteTurkish, cefrLevel, imageScene.",
    ].join(" ");
    const result = normalizeEnrichedWord(await groqJson<EnrichedWord>(system, `Analyze this ${targetLanguage} word or phrase: ${target}`), target);
    // Real US IPA from Free Dictionary — overwrite any model hallucination
    const { fetchPhonetic } = await import("@/lib/phonetic");
    const phonetic = await fetchPhonetic(target);
    return NextResponse.json({ ...result, phonetic });
  } catch (error) {
    console.error("card-enrich error", error);
    return NextResponse.json({ error: "AI kelime açıklamasını oluşturamadı. Groq ayarlarını ve bağlantıyı kontrol et." }, { status: 502 });
  }
}
