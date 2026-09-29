import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import { iconKeyPromptList } from "@/lib/card-icon";

export const runtime = "nodejs";
export const maxDuration = 60;

async function phoneticSafe(target: string) {
  try {
    const { fetchPhonetic } = await import("@/lib/phonetic");
    return await Promise.race([
      fetchPhonetic(target),
      new Promise<string>((resolve) => {
        setTimeout(() => resolve(""), 2000);
      }),
    ]);
  } catch {
    return "";
  }
}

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
      "definition and definitionTurkish: REQUIRED non-empty. definition is the English meaning; definitionTurkish is the Turkish meaning.",
      "translation: the short Turkish gloss of the word.",
      "examples: REQUIRED array of exactly 3 objects { english, turkish }.",
      "Each english sentence: 12-20 words, natural B1-B2, must contain the target exactly as written,",
      "realistic situation, varied structures. turkish = natural Turkish translation.",
      "iconKey: REQUIRED. Exactly one name from this list, the closest visual metaphor for the word's core meaning:",
      iconKeyPromptList() + ".",
      "Do not invent icon names. If nothing fits, use BookOpen or CircleHelp.",
      "imageScene: REQUIRED 10-18 word concrete mnemonic scene for THIS word's core meaning only",
      "(who/what + action). Example: culprit → \"guilty person in handcuffs as a detective points at them\".",
      "No text/letters/logos in the scene. phonetic: always \"\".",
      "JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples, synonyms, collocations, usageNote, usageNoteTurkish, cefrLevel, imageScene, iconKey.",
    ].join(" ");

    const result = normalizeEnrichedWord(
      await groqJson<EnrichedWord>(system, `Analyze this ${targetLanguage} word or phrase: ${target}`),
      target,
    );

    const phonetic = await phoneticSafe(target);

    if (!result.examples.length) {
      console.warn("card-enrich: no examples returned for", target);
    }

    return NextResponse.json({ ...result, phonetic: phonetic || "" });
  } catch (error) {
    console.error("card-enrich error", error);
    return NextResponse.json({ error: "AI kelime açıklamasını oluşturamadı. Groq ayarlarını ve bağlantıyı kontrol et." }, { status: 502 });
  }
}
