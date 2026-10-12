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
  // v3: longer KU examples + native gloss must translate the headword (not leave KU in TR).
  return `v3|${userId}|${native}|${study}|${target.normalize("NFKC").trim().toLocaleLowerCase("en-US")}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** If the model left the Kurmanji headword inside the native gloss, swap it for the translation. */
function polishNativeGloss(turkish: string, headword: string, gloss: string) {
  const tr = turkish.trim();
  const head = headword.trim();
  const meaning = gloss.trim();
  if (!tr || !head || !meaning) return tr;
  if (tr.toLocaleLowerCase("tr-TR") === head.toLocaleLowerCase("tr-TR")) return meaning;
  const re = new RegExp(escapeRegExp(head), "gi");
  if (!re.test(tr)) return tr;
  return tr.replace(re, meaning).replace(/\s+/g, " ").trim();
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

/**
 * Grammatical Kurmanji frames when the model returns English or empty examples.
 * Native gloss MUST use the translation meaning — never leave the KU headword in TR/EN.
 */
function kuFallbackExamples(
  headword: string,
  nativeLanguage: string,
  gloss: string,
): EnrichedWord["examples"] {
  const w = headword.trim();
  const meaning =
    gloss.trim()
    || (nativeLanguage === "en" ? "this idea" : "bu kavram");
  const n = (tr: string, en: string) => (nativeLanguage === "en" ? en : tr);

  return [
    {
      english: `Di axaftina rojane de em pir caran gotina "${w}" bi kar tînin, çimkî wateya wê zelal e.`,
      turkish: n(
        `Günlük konuşmada "${meaning}" ifadesini sık kullanırız, çünkü anlamı nettir.`,
        `In everyday speech we often use "${meaning}", because its meaning is clear.`,
      ),
    },
    {
      english: `Gava ku ez bi hevalên xwe re diaxivim, ez hewl didim ku ${w} bi awayekî rast bi kar bînim.`,
      turkish: n(
        `Arkadaşlarımla konuşurken ${meaning} sözünü doğru kullanmaya çalışırım.`,
        `When I talk with friends I try to use ${meaning} correctly.`,
      ),
    },
    {
      english: `Ev mînak nîşan dide ku ${w} ne tenê peyvek e, belku beşek ji jiyana me ya rojane ye.`,
      turkish: n(
        `Bu örnek, ${meaning} sözünün yalnızca bir kelime değil, günlük hayatımızın bir parçası olduğunu gösterir.`,
        `This example shows that ${meaning} is not just a word, but part of our everyday life.`,
      ),
    },
  ];
}

function polishKuExamples(entry: EnrichedWord): EnrichedWord {
  const head = (entry.target || "").trim();
  const gloss = (entry.translation || "").trim();
  if (!head) return entry;
  return {
    ...entry,
    examples: entry.examples.map((ex) => ({
      ...ex,
      turkish: polishNativeGloss(ex.turkish || "", head, gloss || head),
    })),
  };
}

function ensureKuExamples(entry: EnrichedWord, nativeLanguage: string): EnrichedWord {
  const gloss = (entry.translation || "").trim();
  const good = keepKuExamples(entry.examples).map((ex) => ({
    ...ex,
    turkish: polishNativeGloss(ex.turkish || "", entry.target || "", gloss),
  }));
  if (good.length >= 2) {
    return { ...entry, examples: good.slice(0, 3) };
  }
  return {
    ...entry,
    examples: kuFallbackExamples(entry.target || "", nativeLanguage, gloss),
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
  const minEx = studyLang === "ku" ? 28 : 6;
  const minDef = studyLang === "ku" ? 4 : 8;
  const head = (entry.target || "").trim().toLocaleLowerCase("tr-TR");
  const glossOk =
    studyLang !== "ku"
    || !head
    || entry.examples.every((ex) => {
      const tr = (ex.turkish || "").toLocaleLowerCase("tr-TR");
      // Reject glosses that still paste the Kurmanji headword (axaftin → …axaftin…).
      return !tr.includes(head) || !(entry.translation || "").trim();
    });
  return (
    (entry.definition.trim().length >= minDef || entry.definitionTurkish.trim().length >= minDef)
    && entry.examples.length >= 2
    && entry.examples.every((ex) => ex.english.trim().length >= minEx)
    && examplesMatchStudy(entry, studyLang)
    && glossOk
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
    "CONTENT SAFETY: examples must be classroom-safe / family-friendly. NEVER write sexual, erotic, pornographic, violent-graphic, or crude examples (no turn-ons, intimacy, body-part innuendo, etc.). Prefer school, work, travel, hobbies, daily life.",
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
      "- Write real grammatical Kurmanji a native speaker would accept. Do not invent fake words.",
      "- Each example.english: 12–22 words, natural spoken Kurmanji (conversation / daily life).",
      "- When a well-known Kurmanji saying, proverb, or fixed phrase naturally fits the headword, use it for ONE of the three examples; otherwise write a concrete real-life sentence. Never write stub lines like \"X girîng e\" alone.",
      `- CRITICAL: example.turkish must be a FULL ${native} translation. NEVER leave the Kurmanji headword untranslated in turkish — always use the meaning from "translation" (e.g. headword axaftin → turkish uses "konuşmak", never "axaftin").`,
      'Example shape for headword "axaftin" (translation "konuşmak"):',
      '  {"english":"Di civaka me de axaftina rast û zelal gelek caran pirsgirêkan çareser dike.","turkish":"Toplumumuzda doğru ve açık konuşmak çoğu zaman sorunları çözer."}',
      '  {"english":"Gava ku em bi malbata xwe re rûdinin, em bi dilxweşî diaxivin û guhdarî dikin.","turkish":"Ailemizle oturduğumuzda keyifle konuşur ve dinleriz."}',
      '  {"english":"Gotina pêşiyan dibêje ku axaftin zîvêr e, lê guhdarî zêr e.","turkish":"Atasözü der ki konuşmak gümüştür, dinlemek altındır."}',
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
      ? `Return FULL JSON for Kurmanji headword "${target}". translation in ${native}. definitionTurkish in ${native}. Exactly 3 LONGER examples (12–22 words): english=Kurmanji Latin with "${target}" (include one common saying/proverb if natural); turkish=FULL ${native} using the translated meaning — NEVER leave "${target}" inside turkish.`
      : `Return FULL dictionary JSON for ${study} headword: ${target}. definitionTurkish in ${native}, 3 examples (english=${study} sentence, turkish=${native}), synonyms in ${study}.`
    : targetLanguage === "ku"
      ? `Learner dictionary JSON for Kurmanji word/phrase "${target}". example.english = longer natural Kurmanji sentences (not English, not stubs). example.turkish = full ${native} translation that translates "${target}" (never paste the Kurmanji word into turkish).`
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
async function enrichKuExamplesOnly(target: string, nativeLanguage: string, gloss: string) {
  const native = langName(nativeLanguage);
  const meaning = gloss.trim() || target;
  const system = [
    "Return ONLY JSON: {\"examples\":[{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"}]}",
    "english = grammatical Kurmanji (Latin Hawar), 12–22 words, containing the headword.",
    "Prefer one well-known saying/proverb/fixed phrase when it naturally fits; otherwise concrete daily conversation.",
    `turkish = FULL ${native} translation. Use "${meaning}" for the headword meaning — NEVER leave "${target}" untranslated in turkish.`,
    "Never write English in english. No stub sentences.",
    "Classroom-safe only: no sexual / erotic / crude content.",
  ].join(" ");
  const user = `Headword: "${target}" (means "${meaning}" in ${native}). Three longer natural Kurmanji example sentences with accurate ${native} glosses.`;
  const raw = await groqJson<{ examples?: unknown }>(system, user, {
    timeoutMs: 30_000,
    maxAttempts: 2,
    temperature: 0.2,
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
          const only = await enrichKuExamplesOnly(target, nativeLanguage, result.translation);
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
        // Native gloss field must stay in the learner's native language (usually TR).
        const defTr = result.definitionTurkish.trim();
        const looksKuNative =
          nativeLanguage !== "ku"
          && (/[êîûçşÊÎÛÇŞ]/.test(defTr) || /\b(ez|tu|ew|di|ji|bi|û)\b/i.test(defTr));
        if ((!defTr || looksKuNative) && result.translation.trim()) {
          result = {
            ...result,
            definitionTurkish:
              nativeLanguage === "en"
                ? `${result.translation} — a Kurmanji word/phrase.`
                : `${result.translation} — Kurmancî bir kelime / ifade.`,
          };
        }
        if (!result.definition.trim() && result.translation.trim()) {
          result = {
            ...result,
            definition: `${target} peyveke / îfadeyeke Kurmancî ye; wateya wê "${result.translation}" e.`,
          };
        }
        result = polishKuExamples(ensureKuExamples(result, nativeLanguage));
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
