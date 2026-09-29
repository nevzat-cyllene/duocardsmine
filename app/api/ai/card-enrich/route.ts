import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

type CacheEntry = { at: number; data: EnrichedWord & { phonetic: string } };
const enrichCache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<EnrichedWord & { phonetic: string }>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;

function cacheKey(userId: string, target: string) {
  return `${userId}|${target.normalize("NFKC").trim().toLocaleLowerCase("en-US")}`;
}

function isQuality(entry: EnrichedWord) {
  return (
    entry.definition.trim().length >= 12
    && entry.definitionTurkish.trim().length >= 12
    && entry.examples.length >= 2
    && entry.examples.every((ex) => ex.english.length >= 8)
  );
}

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

function buildSystem(nativeLanguage: string, targetLanguage: string, level: string) {
  return [
    "You are a careful bilingual learner dictionary. Return ONLY valid JSON.",
    `Native language: ${nativeLanguage}. Target language: ${targetLanguage}. CEFR: ${level}.`,
    "For phrasal verbs and multi-sense words (e.g. make up, get over), cover the MAIN senses clearly.",
    "definition: REQUIRED English explanation in 1-3 clear sentences (not a single vague gloss).",
    "definitionTurkish: REQUIRED full Turkish explanation of those senses (proper dictionary style,",
    "NOT a comma list of rough glosses like 'uydurmak, barışmak'). Use complete Turkish with accents.",
    "translation: short Turkish gloss only (can list senses briefly).",
    "partOfSpeech: e.g. phrasal verb, noun, adjective, idiom.",
    "examples: REQUIRED exactly 3 objects { english, turkish }. Each english: natural 10-18 words,",
    "correct spelling, must contain the target as used in that sense. turkish: natural Turkish.",
    "synonyms: REQUIRED 3-6 English near-synonyms or related expressions (for phrasals use related phrasals).",
    "usageNote + usageNoteTurkish: REQUIRED short learner tip (when/how to use, common mistakes).",
    "iconKey: one PascalCase Lucide metaphor for the dominant sense",
    "(make up→Puzzle or Handshake, look up→Search, give up→Frown, ambivalent→Scale).",
    "Never Heart/Star/Smile unless the word is literally about love/happiness.",
    "phonetic: always \"\". imageScene: optional.",
    "JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples, synonyms, collocations, usageNote, usageNoteTurkish, cefrLevel, imageScene, iconKey.",
  ].join(" ");
}

async function enrichOnce(
  system: string,
  targetLanguage: string,
  target: string,
  strict = false,
) {
  const user = strict
    ? `Previous answer was incomplete. Return a FULL dictionary JSON for: ${target}. Must include rich definitionTurkish, 3 correct examples with turkish, synonyms, and usageNoteTurkish.`
    : `Write a full learner dictionary entry for this ${targetLanguage} word or phrase: ${target}`;
  return normalizeEnrichedWord(await groqJson<EnrichedWord>(system, user), target);
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    const body = await request.json() as { target?: unknown; force?: unknown };
    const target = typeof body.target === "string" ? body.target.trim() : "";
    const force = body.force === true;
    if (!target || target.length > 120) {
      return NextResponse.json({ error: "Geçerli bir kelime veya ifade gir." }, { status: 400 });
    }

    const key = cacheKey(user.id, target);
    if (!force) {
      const hit = enrichCache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL_MS && isQuality(hit.data)) {
        return NextResponse.json(hit.data);
      }
      const inflight = pending.get(key);
      if (inflight) return NextResponse.json(await inflight);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("native_language,target_language,cefr_level")
      .eq("id", user.id)
      .maybeSingle();
    const nativeLanguage = profile?.native_language || "tr";
    const targetLanguage = profile?.target_language || "en";
    const level = profile?.cefr_level || "B1";
    const system = buildSystem(nativeLanguage, targetLanguage, level);

    const work = (async () => {
      let result = await enrichOnce(system, targetLanguage, target, false);
      if (!isQuality(result)) {
        try {
          result = await enrichOnce(system, targetLanguage, target, true);
        } catch {
          /* keep first attempt */
        }
      }
      const phonetic = await phoneticSafe(target);
      const payload = { ...result, phonetic: phonetic || "" };
      enrichCache.set(key, { at: Date.now(), data: payload });
      return payload;
    })().finally(() => pending.delete(key));

    pending.set(key, work);
    return NextResponse.json(await work);
  } catch (error) {
    console.error("card-enrich error", error);
    return NextResponse.json(
      { error: "AI kelime açıklamasını oluşturamadı. Groq ayarlarını ve bağlantıyı kontrol et." },
      { status: 502 },
    );
  }
}
