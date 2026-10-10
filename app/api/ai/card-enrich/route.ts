import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import { appLanguageEnglishName, type AppLanguageCode } from "@/lib/language-labels";

export const runtime = "nodejs";
export const maxDuration = 60;

type CacheEntry = { at: number; data: EnrichedWord & { phonetic: string } };
const enrichCache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<EnrichedWord & { phonetic: string }>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;

const LANG_CODES = new Set(["tr", "en", "de", "es", "fr", "ku"]);

function asLang(value: unknown, fallback: string): string {
  const code = String(value || "").trim().toLowerCase();
  return LANG_CODES.has(code) ? code : fallback;
}

function langName(code: string) {
  return appLanguageEnglishName(code as AppLanguageCode);
}

function cacheKey(userId: string, target: string, native: string, study: string) {
  return `${userId}|${native}|${study}|${target.normalize("NFKC").trim().toLocaleLowerCase("en-US")}`;
}

function isQuality(entry: EnrichedWord) {
  return (
    entry.definition.trim().length >= 8
    && entry.definitionTurkish.trim().length >= 8
    && entry.examples.length >= 2
    && entry.examples.every((ex) => ex.english.length >= 6)
  );
}

async function phoneticSafe(target: string, targetLanguage: string) {
  // Free Dictionary IPA is English-oriented; skip for non-English targets.
  if (targetLanguage !== "en") return "";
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
  const native = langName(nativeLanguage);
  const study = langName(targetLanguage);
  return [
    "You are a careful bilingual learner dictionary. Return ONLY valid JSON.",
    `Native language: ${native} (code ${nativeLanguage}).`,
    `Target / study language: ${study} (code ${targetLanguage}). CEFR: ${level}.`,
    `The headword is in ${study}. Do NOT treat it as English unless target language is English.`,
    "For multi-sense words, cover the MAIN senses clearly.",
    `definition: REQUIRED clear explanation of the headword in English metalanguage (1-3 sentences).`,
    `definitionTurkish: REQUIRED full explanation in ${native} (field name is historical — always use the native language, not Turkish unless native is Turkish).`,
    `translation: short gloss in ${native} only.`,
    "partOfSpeech: e.g. noun, verb, adjective, phrasal verb, idiom.",
    "examples: REQUIRED exactly 3 objects { english, turkish }.",
    `  - "english" = example SENTENCE IN ${study} that naturally contains the headword (10-18 words when possible).`,
    `  - "turkish" = natural translation of that sentence into ${native}.`,
    `synonyms: REQUIRED 3-6 near-synonyms in ${study}.`,
    `usageNote: short learner tip in English. usageNoteTurkish: same tip in ${native}.`,
    "iconKey: one PascalCase Lucide metaphor for the dominant sense",
    "(make up→Puzzle or Handshake, look up→Search, give up→Frown, ambivalent→Scale).",
    "Never Heart/Star/Smile unless the word is literally about love/happiness.",
    "phonetic: always \"\". imageScene: optional concrete visual scene.",
    "JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples, synonyms, collocations, usageNote, usageNoteTurkish, cefrLevel, imageScene, iconKey.",
  ].join(" ");
}

async function enrichOnce(
  system: string,
  targetLanguage: string,
  target: string,
  nativeLanguage: string,
  strict = false,
) {
  const study = langName(targetLanguage);
  const native = langName(nativeLanguage);
  const user = strict
    ? `Previous answer was incomplete. Return a FULL dictionary JSON for the ${study} headword: ${target}. Must include rich definitionTurkish (in ${native}), 3 examples where "english" is a ${study} sentence and "turkish" is the ${native} translation, synonyms in ${study}, and usageNoteTurkish in ${native}.`
    : `Write a full learner dictionary entry for this ${study} word or phrase: ${target}`;
  return normalizeEnrichedWord(await groqJson<EnrichedWord>(system, user, { timeoutMs: 35_000, maxAttempts: 2 }), target);
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    const body = await request.json() as {
      target?: unknown;
      force?: unknown;
      nativeLanguage?: unknown;
      targetLanguage?: unknown;
    };
    const target = typeof body.target === "string" ? body.target.trim() : "";
    const force = body.force === true;
    if (!target || target.length > 120) {
      return NextResponse.json({ error: "Geçerli bir kelime veya ifade gir." }, { status: 400 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("native_language,target_language,cefr_level")
      .eq("id", user.id)
      .maybeSingle();

    const nativeLanguage = asLang(body.nativeLanguage ?? profile?.native_language, "tr");
    const targetLanguage = asLang(body.targetLanguage ?? profile?.target_language, "en");
    const level = profile?.cefr_level || "B1";
    const key = cacheKey(user.id, target, nativeLanguage, targetLanguage);

    if (!force) {
      const hit = enrichCache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL_MS && isQuality(hit.data)) {
        return NextResponse.json(hit.data);
      }
      const inflight = pending.get(key);
      if (inflight) return NextResponse.json(await inflight);
    }

    const system = buildSystem(nativeLanguage, targetLanguage, level);

    const work = (async () => {
      let result = await enrichOnce(system, targetLanguage, target, nativeLanguage, false);
      if (!isQuality(result)) {
        try {
          result = await enrichOnce(system, targetLanguage, target, nativeLanguage, true);
        } catch {
          /* keep first attempt */
        }
      }
      const phonetic = await phoneticSafe(target, targetLanguage);
      const payload = { ...result, phonetic: phonetic || "" };
      if (isQuality(payload)) {
        enrichCache.set(key, { at: Date.now(), data: payload });
      }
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
