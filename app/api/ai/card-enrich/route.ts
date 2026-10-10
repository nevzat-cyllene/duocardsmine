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

/** Strong English markers only — avoid single letters like "a"/"an" that false-flag Kurmanji. */
const EN_MARKER =
  /\b(the|and|is|are|was|were|have|has|this|that|with|for|from|will|would|can|could|they|their|about|into|your|you|she|he|been|being|which|what|when|where|who|how|not|but)\b/gi;
const KU_MARKER =
  /\b(ez|tu|ew|em|hûn|wan|ye|yê|ya|ên|bi|ji|di|li|û|heye|nîne|dixwaz|dibêj|dikim|dike|dikin|bû|bûm|bûn|min|te|wî|wê|me|we|gelek|girîng|jiyan|welat|rojane|pêwîst)\b/gi;
const KU_CHARS = /[êîûçşÊÎÛÇŞ]/;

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

function sentenceLooksKurmanji(sentence: string) {
  const text = sentence.trim();
  if (text.length < 4) return false;
  const enHits = (text.match(EN_MARKER) || []).length;
  const kuHits = (text.match(KU_MARKER) || []).length;
  const hasKu = KU_CHARS.test(text) || kuHits >= 1;
  if (enHits >= 2 && !hasKu) return false;
  if (enHits >= 3 && kuHits === 0) return false;
  return true;
}

function examplesMatchStudy(entry: EnrichedWord, studyLang: string) {
  if (studyLang !== "ku") return entry.examples.length >= 2;
  return entry.examples.filter((ex) => sentenceLooksKurmanji(ex.english)).length >= 2;
}

function keepKuExamples(examples: EnrichedWord["examples"]) {
  return examples.filter((ex) => sentenceLooksKurmanji(ex.english));
}

/** Grammatical Kurmanji frames when the model returns English or empty examples. */
function kuFallbackExamples(headword: string, nativeLanguage: string): EnrichedWord["examples"] {
  const w = headword.trim();
  const glossNative = (tr: string, en: string) =>
    nativeLanguage === "en" ? en : nativeLanguage === "ku" ? tr : tr;

  return [
    {
      english: `${w} di jiyana rojane de gelek girîng e.`,
      turkish: glossNative(
        `${w} günlük hayatta çok önemlidir.`,
        `${w} is very important in everyday life.`,
      ),
    },
    {
      english: `Ez der barê ${w} de diaxivim.`,
      turkish: glossNative(
        `${w} hakkında konuşuyorum.`,
        `I am talking about ${w}.`,
      ),
    },
    {
      english: `Ev ${w} ji bo welatê me pêwîst e.`,
      turkish: glossNative(
        `Bu ${w} ülkemiz için gereklidir.`,
        `This ${w} is necessary for our country.`,
      ),
    },
  ];
}

function ensureKuExamples(entry: EnrichedWord, nativeLanguage: string): EnrichedWord {
  const good = keepKuExamples(entry.examples);
  if (good.length >= 2) {
    return { ...entry, examples: good.slice(0, 3) };
  }
  return {
    ...entry,
    examples: kuFallbackExamples(entry.target || "", nativeLanguage),
  };
}

/** Always-usable Kurmanji payload when Groq is down or returns junk. */
function kuOfflinePayload(target: string, nativeLanguage: string, seed?: Partial<EnrichedWord>): EnrichedWord & { phonetic: string } {
  const base = normalizeEnrichedWord(
    {
      translation: seed?.translation || "",
      definition:
        seed?.definition
        || `${target} peyveke / îfadeyeke Kurmancî ye û di axaftina rojane de tê bikaranîn.`,
      definitionTurkish:
        seed?.definitionTurkish
        || (seed?.translation
          ? `${seed.translation} — Kurmancî bir kelime / ifadedir.`
          : `${target} — Kurmancî bir kelime / ifadedir.`),
      partOfSpeech: seed?.partOfSpeech || "noun",
      synonyms: seed?.synonyms || [],
      examples: seed?.examples || [],
    },
    target,
  );
  const withEx = ensureKuExamples(base, nativeLanguage);
  return { ...withEx, phonetic: "" };
}

function isQuality(entry: EnrichedWord, studyLang: string) {
  const minEx = studyLang === "ku" ? 4 : 6;
  const minDef = studyLang === "ku" ? 4 : 8;
  return (
    (entry.definition.trim().length >= minDef || entry.definitionTurkish.trim().length >= minDef)
    && entry.examples.length >= 2
    && entry.examples.every((ex) => ex.english.trim().length >= minEx)
    && examplesMatchStudy(entry, studyLang)
  );
}

function isUsable(entry: EnrichedWord) {
  return (
    entry.translation.trim().length >= 1
    || entry.definition.trim().length >= 4
    || entry.definitionTurkish.trim().length >= 4
    || entry.examples.some((ex) => ex.english.trim().length >= 3)
  );
}

async function phoneticSafe(target: string, targetLanguage: string) {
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
  const lines = [
    "You are a careful bilingual learner dictionary. Return ONLY valid JSON.",
    `Native language: ${native} (code ${nativeLanguage}).`,
    `Target / study language: ${study} (code ${targetLanguage}). CEFR: ${level}.`,
    `The headword is in ${study}. Do NOT treat it as English unless target language is English.`,
    `definition: REQUIRED clear explanation of the headword IN ${study} (the study/target language) — 1-3 sentences. Not English unless study language is English.`,
    `definitionTurkish: full explanation in ${native} (historical field name — always write in ${native}).`,
    `translation: short gloss in ${native} only.`,
    "partOfSpeech: e.g. noun, verb, adjective.",
    "examples: REQUIRED exactly 3 objects { english, turkish }.",
    `  - "english" = one complete example SENTENCE IN ${study} containing the headword.`,
    `  - "turkish" = accurate translation into ${native}.`,
    `synonyms: 3-6 near-synonyms in ${study}.`,
    `usageNote: short tip in ${study}. usageNoteTurkish: same tip in ${native}.`,
    'phonetic: "". iconKey: PascalCase Lucide metaphor. imageScene: optional.',
    "JSON keys: target, translation, definition, definitionTurkish, partOfSpeech, phonetic, examples, synonyms, collocations, usageNote, usageNoteTurkish, cefrLevel, imageScene, iconKey.",
  ];

  if (targetLanguage === "ku") {
    lines.push(
      "KURMANJI ONLY:",
      "- Latin Hawar script (ç ê î ş û). Never Arabic script.",
      '- The JSON key "english" is historical — its VALUE must be Kurmanji, NEVER English.',
      "- Write real grammatical Kurmanji a native speaker would accept.",
      "- Prefer: ez/tu/ew/em/hûn, heye/nîne, di … de, ji bo, gelek girîng e.",
      "- Do not invent fake Kurdish words.",
      'Example shape for headword "aborî":',
      '  {"english":"Aborîya welatê me sal bi sal mezin dibe.","turkish":"Ülkemizin ekonomisi yıldan yıla büyüyor."}',
      '  {"english":"Em der barê aborîyê de diaxivin.","turkish":"Ekonomi hakkında konuşuyoruz."}',
      '  {"english":"Aborî di jiyana me de rolek mezin dileyîze.","turkish":"Ekonomi hayatımızda büyük bir rol oynar."}',
    );
  }

  return lines.join(" ");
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
    ? targetLanguage === "ku"
      ? `Return FULL JSON for Kurmanji headword "${target}". translation in ${native}. definitionTurkish in ${native}. Exactly 3 examples: english=Kurmanji Latin sentence with "${target}", turkish=${native} gloss. ZERO English sentences in example.english.`
      : `Return FULL dictionary JSON for ${study} headword: ${target}. definitionTurkish in ${native}, 3 examples (english=${study} sentence, turkish=${native}), synonyms in ${study}.`
    : targetLanguage === "ku"
      ? `Learner dictionary JSON for Kurmanji word/phrase "${target}". example.english must be Kurmanji sentences (not English). example.turkish = ${native}.`
      : `Full learner dictionary entry for this ${study} word or phrase: ${target}`;

  return normalizeEnrichedWord(
    await groqJson<EnrichedWord>(system, user, {
      timeoutMs: 45_000,
      maxAttempts: 3,
      temperature: targetLanguage === "ku" ? 0.1 : 0.25,
    }),
    target,
  );
}

/** Focused second pass: only examples, when the first pass returned English. */
async function enrichKuExamplesOnly(target: string, nativeLanguage: string) {
  const native = langName(nativeLanguage);
  const system = [
    "Return ONLY JSON: {\"examples\":[{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"}]}",
    "english = grammatical Kurmanji (Latin Hawar) sentence containing the headword.",
    `turkish = ${native} translation.`,
    "Never write English in english.",
  ].join(" ");
  const user = `Headword: "${target}". Three short correct Kurmanji example sentences.`;
  const raw = await groqJson<{ examples?: unknown }>(system, user, {
    timeoutMs: 30_000,
    maxAttempts: 2,
    temperature: 0.1,
  });
  return normalizeEnrichedWord({ examples: raw.examples }, target).examples;
}

export async function POST(request: Request) {
  let debugTarget = "";
  let debugStudy = "en";
  let debugNative = "tr";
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
    debugTarget = target;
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
    debugNative = nativeLanguage;
    debugStudy = targetLanguage;
    const level = profile?.cefr_level || "B1";
    const key = cacheKey(user.id, target, nativeLanguage, targetLanguage);

    // #region agent log
    fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
      body: JSON.stringify({
        sessionId: "2bacad",
        runId: "pre-fix",
        hypothesisId: "KU",
        location: "card-enrich/route.ts:POST",
        message: "enrich request",
        data: { target, nativeLanguage, targetLanguage, bodyTarget: body.targetLanguage ?? null },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    if (!force) {
      const hit = enrichCache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL_MS && isQuality(hit.data, targetLanguage)) {
        return NextResponse.json(hit.data);
      }
      const inflight = pending.get(key);
      if (inflight) return NextResponse.json(await inflight);
    }

    const system = buildSystem(nativeLanguage, targetLanguage, level);

    const work = (async () => {
      let result: EnrichedWord;
      try {
        result = await enrichOnce(system, targetLanguage, target, nativeLanguage, false);
      } catch (err) {
        // #region agent log
        fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
          body: JSON.stringify({
            sessionId: "2bacad",
            runId: "pre-fix",
            hypothesisId: "KU",
            location: "card-enrich/route.ts:enrichOnce-fail",
            message: "first enrich failed",
            data: {
              targetLanguage,
              err: err instanceof Error ? err.message : String(err),
            },
            timestamp: Date.now(),
          }),
        }).catch(() => {});
        // #endregion
        result = targetLanguage === "ku"
          ? kuOfflinePayload(target, nativeLanguage)
          : normalizeEnrichedWord({}, target);
      }

      if (!isQuality(result, targetLanguage)) {
        try {
          result = await enrichOnce(system, targetLanguage, target, nativeLanguage, true);
        } catch {
          /* keep first */
        }
      }

      if (targetLanguage === "ku" && !examplesMatchStudy(result, "ku")) {
        try {
          const only = await enrichKuExamplesOnly(target, nativeLanguage);
          const merged = keepKuExamples(only);
          if (merged.length >= 2) {
            result = { ...result, examples: merged.slice(0, 3) };
          }
        } catch {
          /* fallback below */
        }
        result = ensureKuExamples(result, nativeLanguage);
      }

      if (targetLanguage === "ku") {
        if (!result.definitionTurkish.trim() && result.translation.trim()) {
          result = {
            ...result,
            definitionTurkish: `${result.translation} — peyveke Kurmancî.`,
          };
        }
        if (!result.definition.trim() && result.translation.trim()) {
          result = {
            ...result,
            definition: `Kurmanji word meaning “${result.translation}”.`,
          };
        }
        result = ensureKuExamples(result, nativeLanguage);
      }

      const phonetic = await phoneticSafe(target, targetLanguage);
      let payload = { ...result, phonetic: phonetic || "" };

      if (targetLanguage === "ku" && (!isUsable(payload) || payload.examples.length < 2)) {
        payload = kuOfflinePayload(target, nativeLanguage, payload);
      }

      if (!isUsable(payload) && payload.examples.length === 0) {
        throw new Error("Enrichment returned empty dictionary payload.");
      }

      if (isQuality(payload, targetLanguage) || (targetLanguage === "ku" && payload.examples.length >= 2)) {
        enrichCache.set(key, { at: Date.now(), data: payload });
      }
      return payload;
    })().finally(() => pending.delete(key));

    pending.set(key, work);
    return NextResponse.json(await work);
  } catch (error) {
    console.error("card-enrich error", error);
    // #region agent log
    fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
      body: JSON.stringify({
        sessionId: "2bacad",
        runId: "pre-fix",
        hypothesisId: "KU",
        location: "card-enrich/route.ts:catch",
        message: "enrich outer catch",
        data: {
          debugTarget,
          debugStudy,
          err: error instanceof Error ? error.message : String(error),
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    // Kurmanji: never leave the learner with a hard Groq error — return offline examples.
    if (debugStudy === "ku" && debugTarget) {
      return NextResponse.json(kuOfflinePayload(debugTarget, debugNative));
    }
    return NextResponse.json(
      { error: "AI kelime açıklamasını oluşturamadı. Groq ayarlarını ve bağlantıyı kontrol et." },
      { status: 502 },
    );
  }
}
