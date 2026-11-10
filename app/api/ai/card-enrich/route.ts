import { hasThreeExamples } from "@/lib/card-content";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import { appLanguageEnglishName, type AppLanguageCode } from "@/lib/language-labels";
import {
  isKuExampleStub,
  isKuMeaningPlaceholder,
  nativeDefinitionFromGloss,
  studyDefinitionFromGloss,
} from "@/lib/ku-dictionary-copy";
import { lookupTranslation } from "@/lib/translate-lookup";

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
  // v8: KU example bridge (EN/TR → Kurmanji) + meaning-locked imageScene.
  return `v8|${userId}|${native}|${study}|${target.normalize("NFKC").trim().toLocaleLowerCase("en-US")}`;
}

function hasUsableImageScene(scene?: string | null) {
  return (scene || "").replace(/\s+/g, " ").trim().length >= 8;
}

/** Common native glosses that collide with English (fare=ticket) or need a concrete EN image lock. */
const IMAGE_GLOSS_EN: Record<string, string> = {
  fare: "mouse",
  sıçan: "mouse",
  sicam: "mouse",
  mouse: "mouse",
  rat: "rat",
  kalem: "pencil",
  pencil: "pencil",
  pen: "pen",
  kağıt: "sheet of paper",
  kagit: "sheet of paper",
  paper: "sheet of paper",
  kitap: "book",
  book: "book",
  mobilya: "furniture",
  furniture: "furniture",
  masa: "table",
  sandalye: "chair",
  top: "ball",
  ball: "ball",
  kedi: "cat",
  köpek: "dog",
  kopek: "dog",
};

function englishImageLock(gloss: string, nativeLanguage: string) {
  const g = gloss.trim();
  if (!g) return "";
  const key = g.toLocaleLowerCase("tr-TR");
  if (IMAGE_GLOSS_EN[key]) return IMAGE_GLOSS_EN[key];
  if (nativeLanguage === "en") return g.slice(0, 40);
  return "";
}

function imageSceneFromMeaning(gloss: string, englishLock?: string) {
  const en = (englishLock || "").trim();
  const g = gloss.trim();
  if (en) return `simple educational illustration of a ${en}, white background, no text`;
  if (g) return `simple educational flashcard of the real-world thing meaning "${g}", white background, no text`;
  return "";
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

function isGoodKuExample(sentence: string, headword = "") {
  if (isKuExampleStub(sentence)) return false;
  if (sentenceLooksKurmanji(sentence)) return true;
  // Accept Latin lines that contain the headword and aren't clearly English prose.
  const head = headword.trim();
  if (!head) return false;
  const lower = sentence.toLocaleLowerCase("tr-TR");
  if (!lower.includes(head.toLocaleLowerCase("tr-TR"))) return false;
  const enHits = (sentence.match(EN_MARKER) || []).length;
  return enHits < 3;
}

function examplesMatchStudy(entry: EnrichedWord, studyLang: string) {
  if (studyLang !== "ku") return entry.examples.length >= 2;
  const head = entry.target || "";
  return entry.examples.filter((ex) => isGoodKuExample(ex.english, head)).length >= 2;
}

function keepKuExamples(examples: EnrichedWord["examples"], headword = "") {
  return examples.filter((ex) => isGoodKuExample(ex.english, headword));
}

function polishKuExamples(entry: EnrichedWord): EnrichedWord {
  const head = (entry.target || "").trim();
  const gloss = (entry.translation || "").trim();
  if (!head) return entry;
  return {
    ...entry,
    examples: keepKuExamples(entry.examples, head).slice(0, 3).map((ex) => ({
      ...ex,
      turkish: polishNativeGloss(ex.turkish || "", head, gloss || head),
    })),
  };
}

/** Keep only real Groq examples — never invent template sentences. */
function mergeKuExamples(entry: EnrichedWord): EnrichedWord {
  const gloss = (entry.translation || "").trim();
  const head = entry.target || "";
  const good = keepKuExamples(entry.examples, head).map((ex) => ({
    ...ex,
    turkish: polishNativeGloss(ex.turkish || "", head, gloss),
  }));
  return { ...entry, examples: good.slice(0, 3) };
}

/** Gloss + defs only when Groq is down — examples stay empty (client can retry). */
function kuOfflinePayload(target: string, nativeLanguage: string, seed?: Partial<EnrichedWord>): EnrichedWord & { phonetic: string } {
  const gloss = (seed?.translation || "").trim();
  const pos = seed?.partOfSpeech || "noun";
  const goodExamples = keepKuExamples(seed?.examples || [], target);
  const defTr =
    seed?.definitionTurkish && !isKuMeaningPlaceholder(seed.definitionTurkish, target)
      ? seed.definitionTurkish
      : gloss
        ? nativeDefinitionFromGloss(gloss, target, nativeLanguage, pos)
        : "";
  const defStudy =
    seed?.definition && !isKuMeaningPlaceholder(seed.definition, target)
      ? seed.definition
      : gloss
        ? studyDefinitionFromGloss(gloss, target, nativeLanguage, pos)
        : "";
  const enLock = englishImageLock(gloss, nativeLanguage);
  const imageScene =
    (seed?.imageScene || "").trim()
    || imageSceneFromMeaning(gloss, enLock);
  const base = normalizeEnrichedWord(
    {
      translation: gloss,
      definition: defStudy,
      definitionTurkish: defTr,
      partOfSpeech: pos,
      synonyms: seed?.synonyms || [],
      collocations: seed?.collocations || [],
      usageNote: seed?.usageNote || "",
      usageNoteTurkish: seed?.usageNoteTurkish || "",
      examples: goodExamples,
      imageScene,
    },
    target,
  );
  return { ...base, phonetic: "" };
}

function isShallowNativeDef(text: string, gloss: string, headword: string) {
  const value = text.trim();
  if (!value) return true;
  if (isKuMeaningPlaceholder(value, headword)) return true;
  if (value.length < 48) return true;
  if (gloss && value.toLocaleLowerCase("tr-TR") === gloss.toLocaleLowerCase("tr-TR")) return true;
  if (/^\S+(\s+\([^)]+\))?\s*$/.test(value)) return true; // "gazete" / "gazete (noun)"
  if (/sözcüğünün karşılığı/i.test(value) && value.length < 90) return true;
  return false;
}

function polishKuDefinitions(
  entry: EnrichedWord,
  target: string,
  nativeLanguage: string,
): EnrichedWord {
  const gloss = entry.translation.trim();
  if (!gloss) return entry;
  let definitionTurkish = entry.definitionTurkish.trim();
  let definition = entry.definition.trim();
  const defTrKu =
    nativeLanguage !== "ku"
    && (/[êîûçşÊÎÛÇŞ]/.test(definitionTurkish) || /\b(ez|tu|ew|di|ji|bi|û)\b/i.test(definitionTurkish));

  if (!definitionTurkish || isShallowNativeDef(definitionTurkish, gloss, target) || defTrKu) {
    definitionTurkish = nativeDefinitionFromGloss(gloss, target, nativeLanguage, entry.partOfSpeech);
  }
  if (!definition || isKuMeaningPlaceholder(definition, target) || definition.length < 24) {
    definition = studyDefinitionFromGloss(gloss, target, nativeLanguage, entry.partOfSpeech);
  }
  return { ...entry, definition, definitionTurkish };
}

function isQuality(entry: EnrichedWord, studyLang: string) {
  const minEx = studyLang === "ku" ? 32 : 6;
  const minDef = studyLang === "ku" ? 48 : 8;
  const head = (entry.target || "").trim().toLocaleLowerCase("tr-TR");
  const glossOk =
    studyLang !== "ku"
    || !head
    || entry.examples.every((ex) => {
      const tr = (ex.turkish || "").toLocaleLowerCase("tr-TR");
      // Reject glosses that still paste the Kurmanji headword (axaftin → …axaftin…).
      return !tr.includes(head) || !(entry.translation || "").trim();
    });
  const noStubs =
    studyLang !== "ku"
    || entry.examples.every((ex) => !isKuExampleStub(ex.english));
  const defOk =
    studyLang !== "ku"
    || (!isShallowNativeDef(entry.definitionTurkish, entry.translation, entry.target)
      && !isKuMeaningPlaceholder(entry.definition, entry.target));
  const synOk = studyLang !== "ku" || entry.synonyms.filter(Boolean).length >= 2;
  const usageOk =
    studyLang !== "ku"
    || (entry.usageNoteTurkish || entry.usageNote || "").trim().length >= 12;
  const hasDef =
    studyLang === "ku"
      ? entry.definitionTurkish.trim().length >= minDef
      : (entry.definition.trim().length >= minDef || entry.definitionTurkish.trim().length >= minDef);
  return (
    hasDef
    && entry.examples.length >= 2
    && entry.examples.every((ex) => ex.english.trim().length >= minEx)
    && examplesMatchStudy(entry, studyLang)
    && glossOk
    && noStubs
    && defOk
    && synOk
    && usageOk
  );
}

function englishBodyMissing(entry: EnrichedWord) {
  const meaning = (entry.definitionTurkish || entry.definition || "").trim();
  const examples = entry.examples.filter((ex) => ex.english.trim().length >= 8);
  return examples.length < 2 || meaning.length < 8;
}

function longerText(current: string, incoming: string) {
  return incoming.trim().length > current.trim().length ? incoming : current;
}

/** Keep every filled dictionary field. A later gloss must not wipe examples or meanings. */
function mergeEnglishEntry(base: EnrichedWord, extra: EnrichedWord): EnrichedWord {
  const extraResolved = Boolean(extra.inputLanguage && extra.target.trim() && extra.target.trim() !== base.target.trim());
  const examples = extra.examples.length > base.examples.length ? extra.examples : base.examples;
  return {
    ...base,
    target: extraResolved ? extra.target : base.target || extra.target,
    inputLanguage: extraResolved ? extra.inputLanguage : base.inputLanguage || extra.inputLanguage,
    translation: longerText(base.translation, extra.translation),
    definition: longerText(base.definition, extra.definition),
    definitionTurkish: longerText(base.definitionTurkish, extra.definitionTurkish),
    partOfSpeech: base.partOfSpeech || extra.partOfSpeech,
    phonetic: base.phonetic || extra.phonetic,
    examples,
    synonyms: extra.synonyms.length > base.synonyms.length ? extra.synonyms : base.synonyms,
    collocations: extra.collocations.length > base.collocations.length ? extra.collocations : base.collocations,
    usageNote: longerText(base.usageNote, extra.usageNote),
    usageNoteTurkish: longerText(base.usageNoteTurkish, extra.usageNoteTurkish),
    cefrLevel: base.cefrLevel || extra.cefrLevel,
    imageScene: longerText(base.imageScene, extra.imageScene),
    iconKey: base.iconKey || extra.iconKey,
  };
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
    `translation: gloss in ${native} only — must cover the FULL headword/phrase meaning.`,
    "  Single-word headwords: 1–4 words. Multi-word phrases: concise but complete (never collapse a phrase to one related adjective).",
    '  Bad: "Quickness in doing something" → "hızlı". Good: "bir şeyi yapmada çeviklik" / "yapma hızı".',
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

  if (targetLanguage === "en" && nativeLanguage !== "en") {
    lines.push(
      `The learner may type either English or ${native} into the target box. Detect it and always return inputLanguage as exactly "en" or "${nativeLanguage}".`,
      `If the input is clearly ${native}: target MUST be its natural English learner headword or phrase; translation MUST be the original ${native} meaning; all three example.english sentences MUST use the English target and example.turkish must translate them into ${native}.`,
      "If the input is already valid English, keep target equal to the learner's English input and use inputLanguage \"en\". Prefer English for genuinely ambiguous spellings.",
      "Never put a native-language word in target or in example.english after resolving native input.",
    );
  }

  if (targetLanguage === "ku") {
    lines.push(
      "KURMANJI LEARNER DICTIONARY — MATCH ENGLISH ENTRY DEPTH:",
      "- Latin Hawar (ç ê î ş û). Never Arabic script. Never English in example.english.",
      `- translation: ${native} gloss covering the full headword (single word: 1–4 words; phrases: complete sense, not one adjective).`,
      `- definitionTurkish: REQUIRED 2–3 FULL ${native} sentences like a real dictionary: core meaning, nuance, when used. NOT just the gloss. NOT "X (noun)".`,
      "- definition: 1–2 Kurmanji sentences explaining the meaning (Latin Hawar).",
      `- synonyms: 3–6 real Kurmanji near-synonyms (Hawar). collocations: 2–4 common Kurmanji pairs with the headword.`,
      `- usageNote: tip in Kurmanji. usageNoteTurkish: same tip in ${native} (register, grammar, common mistake).`,
      "- examples: exactly 3 UNIQUE sentences that SEMANTICALLY FIT the word's meaning (who does what with it).",
      "- CRITICAL SEMANTICS: never write nonsense that contradicts the gloss (e.g. for 'derew'=lie do NOT say lying is necessary/good; for 'gog'=ball write children playing football, not abstract 'using the word').",
      "- Prefer authentic Kurmanji vibe — gotinên pêşiyan / idioms when a real one fits THIS word; else lived scenes (malbat, gund, Newroz, lîstik, qehwexane).",
      "- FORBIDDEN templates: 'Di axaftina rojane…', 'Dayika min X anî malê', 'Zarokan pirsî', 'Hevalê min got ku X … pêwîst e', 'Îro li dikanê…', or any meta sentence ABOUT using the word.",
      `- example.turkish: full ${native}; translate the headword with the gloss — never leave Kurmanji inside turkish.`,
      "- iconKey: pick a fitting Lucide metaphor (Circle for ball/gog/top). imageScene: short concrete visual (e.g. kids kicking a football).",
      'Gold sample "gog"→"top":',
      '  definitionTurkish:"Kurmancîde \'gog\' top demektir; genellikle futbol veya çocuk oyunlarında kullanılan yuvarlak oyuncak/spor topu. Çocuklar sokakta veya sahada gogê dilîzin."',
      '  synonyms:["top","topa","gol"]',
      '  {"english":"Zarokên gundî li kolanê gog dilîzin û dilşad dikin.","turkish":"Köy çocukları sokakta top oynayıp eğleniyor."}',
      '  {"english":"Hevalê min gogê avêt û min jî girt.","turkish":"Arkadaşım topu attı ve ben de tuttum."}',
    );
  }

  if (targetLanguage === "en") lines.push(
    "For a complete input sentence, translation must preserve the ENTIRE meaning, tense, negation, names and tone. Never reduce it to a dictionary gloss. Examples may be natural related paraphrases; do not embed the whole sentence as a headword.",
    "For words and idioms, choose one clear common sense and use that SAME sense in the translation and all three examples. Examples should be distinct, natural, concrete everyday sentences (usually 5-12 words).",
    "Do not invent dictionary definitions from a guessed translation. Keep explanations concise. Return all three bilingual pairs together."
  );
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
      ? `FULL English-parity dictionary JSON for Kurmanji "${target}". Must include: translation; definitionTurkish (2–3 ${native} sentences); definition (Kurmanji); synonyms[3+]; usageNoteTurkish; 3 cultural/natural example pairs. Prefer a real gotin/îdiom if one fits. No meta stubs.`
      : `Return FULL dictionary JSON for ${study} headword: ${target}. definitionTurkish in ${native}, 3 examples (english=${study} sentence, turkish=${native}), synonyms in ${study}.`
    : targetLanguage === "ku"
      ? `Kurmanji dictionary entry for "${target}" at the same depth as an English learner dictionary: rich ${native} definitionTurkish, synonyms, usageNoteTurkish, and 3 authentic Kurmanji examples (idiom/proverb if natural, else lived cultural scenes).`
      : targetLanguage === "en" && nativeLanguage !== "en"
        ? `The learner typed "${target}". It may be English or ${native}. Detect inputLanguage first; if it is ${native}, resolve it to the natural English target, then return the complete English learner dictionary entry with three English/${native} example pairs.`
      : `Full learner dictionary entry for this ${study} word or phrase: ${target}`;

  const raw = await groqJson<EnrichedWord>(system, user, {
      // KU: one fast shot — depth/extra passes only if examples missing.
      timeoutMs: targetLanguage === "ku" ? 18_000 : targetLanguage === "en" ? 12_000 : 45_000,
      maxAttempts: targetLanguage === "ku" || targetLanguage === "en" ? 1 : 3,
      temperature: targetLanguage === "ku" ? 0.35 : 0.25,
    });
  const detected = String(raw.inputLanguage || "").trim().toLowerCase();
  const nativeInput = targetLanguage === "en" && nativeLanguage !== "en" && detected === nativeLanguage;
  const normalized = normalizeEnrichedWord(raw, target, { acceptModelTarget: nativeInput });
  return {
    ...normalized,
    inputLanguage: nativeInput ? nativeLanguage : targetLanguage,
  };
}

/** Dedicated pass: cultural / idiomatic Kurmanji examples. */
async function enrichKuExamplesOnly(
  target: string,
  nativeLanguage: string,
  gloss: string,
  partOfSpeech?: string,
) {
  const native = langName(nativeLanguage);
  const meaning = gloss.trim() || target;
  const pos = (partOfSpeech || "noun").trim();
  const system = [
    "Return ONLY JSON: {\"examples\":[{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"}]}",
    "You are a Kurmanji (Kurmancî) native lexicographer writing learner examples with soul.",
    `Headword "${target}" (${pos}) means "${meaning}" in ${native}.`,
    "english = Latin Hawar Kurmanji, 8–18 words, MUST contain the headword.",
    "Each sentence must be a PLAUSIBLE real use of that meaning.",
    `turkish = full accurate ${native}; use "${meaning}" for the headword.`,
    "FORBIDDEN templates: Dayika min…anî malê, Zarokan pirsî, Hevalê min got ku X pêwîst e, Îro li dikanê, Di axaftina rojane…, English, Arabic script.",
  ].join(" ");
  const user = `Three concrete example pairs for "${target}" = "${meaning}". Fast and natural.`;
  const raw = await groqJson<{ examples?: unknown }>(system, user, {
    timeoutMs: 14_000,
    maxAttempts: 1,
    temperature: 0.4,
  });
  return keepKuExamples(normalizeEnrichedWord({ examples: raw.examples }, target).examples, target);
}

/**
 * Reliability bridge: invent EN (or native) meaning-scenes first, then render as Kurmanji.
 * Used when direct Kurmanji generation fails — still returns real semantic examples, not templates.
 */
async function enrichKuExamplesViaBridge(
  target: string,
  nativeLanguage: string,
  gloss: string,
  partOfSpeech?: string,
) {
  const native = langName(nativeLanguage);
  const meaning = gloss.trim() || target;
  const pos = (partOfSpeech || "noun").trim();
  const enLock = englishImageLock(meaning, nativeLanguage);
  const system = [
    "Return ONLY JSON: {\"examples\":[{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"},{\"english\":\"\",\"turkish\":\"\"}],\"imageScene\":\"\",\"englishGloss\":\"\"}",
    "METHOD (required): (1) invent 3 simple classroom-safe English sentences about the MEANING;",
    "(2) translate each into Kurmanji Latin Hawar;",
    "(3) put the Kurmanji sentence in field \"english\" and the native translation in \"turkish\".",
    `Headword "${target}" (${pos}) means "${meaning}" in ${native}${enLock ? ` / English "${enLock}"` : ""}.`,
    `Field english = Kurmanji (Hawar), 8–18 words, MUST contain the exact headword "${target}" (not the English/Turkish gloss).`,
    `Field turkish = full accurate ${native}; use "${meaning}" for the headword sense.`,
    `englishGloss = 1–3 plain English words for the thing (e.g. mouse, pencil, book)${enLock ? ` — prefer "${enLock}"` : ""}.`,
    "imageScene = short English visual for a flashcard (concrete object/animal, white background, no text).",
    "Never put English prose in field english. No Arabic script. No meta sentences about using the word.",
  ].join(" ");
  const user = `Bridge examples for "${target}" = "${meaning}". English meaning scenes → Kurmanji with headword.`;
  const raw = await groqJson<{
    examples?: unknown;
    imageScene?: unknown;
    englishGloss?: unknown;
  }>(system, user, {
    timeoutMs: 16_000,
    maxAttempts: 1,
    temperature: 0.35,
  });
  const examples = keepKuExamples(normalizeEnrichedWord({ examples: raw.examples }, target).examples, target);
  const englishGloss = String(raw.englishGloss || enLock || "").trim().slice(0, 40);
  const imageScene =
    String(raw.imageScene || "").trim()
    || imageSceneFromMeaning(meaning, englishGloss || enLock);
  return { examples, imageScene, englishGloss };
}

async function ensureKuImageScene(
  entry: EnrichedWord,
  nativeLanguage: string,
  englishGlossHint = "",
): Promise<EnrichedWord> {
  if (hasUsableImageScene(entry.imageScene)) return entry;
  const gloss = entry.translation.trim();
  let en = englishGlossHint.trim() || englishImageLock(gloss, nativeLanguage);
  if (!en && gloss && nativeLanguage !== "en") {
    try {
      const look = await lookupTranslation(gloss, nativeLanguage, "en", { allowGroq: true });
      en = look.translation.trim().slice(0, 40);
    } catch {
      /* keep empty */
    }
  }
  const scene = imageSceneFromMeaning(gloss || entry.target, en);
  return scene ? { ...entry, imageScene: scene } : entry;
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
    if (!target || target.length > 400) {
      return NextResponse.json({ error: "Geçerli bir kelime veya ifade gir." }, { status: 400 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("native_language,target_language,cefr_level")
      .eq("id", user.id)
      .maybeSingle();

    const nativeLanguage = asLang(body.nativeLanguage ?? profile?.native_language, "tr");
    const targetLanguage = asLang(body.targetLanguage ?? profile?.target_language, "en");
    if (targetLanguage !== "en" && target.length > 120) {
      return NextResponse.json({ error: "Geçerli bir kelime veya ifade gir." }, { status: 400 });
    }
    debugNative = nativeLanguage;
    debugStudy = targetLanguage;
    // Full enrich pipeline is only ready for EN + KU study languages.
    if (targetLanguage !== "en" && targetLanguage !== "ku") {
      return NextResponse.json(
        {
          error: "STUDY_LANGUAGE_COMING_SOON",
          code: "STUDY_LANGUAGE_COMING_SOON",
          targetLanguage,
        },
        { status: 503 },
      );
    }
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

      if (targetLanguage === "ku") {
        // Parallel: one enrich + gloss. Extra example pass ONLY if first shot lacks examples.
        // Depth (synonyms/usage) runs only after examples exist — never blocks chips.
        const [enrichSettled, glossSettled] = await Promise.allSettled([
          enrichOnce(system, "ku", target, nativeLanguage, true),
          lookupTranslation(target, "ku", nativeLanguage, { allowGroq: true }),
        ]);
        if (enrichSettled.status === "fulfilled") {
          result = enrichSettled.value;
        } else {
          result = normalizeEnrichedWord({}, target);
        }
        const gloss =
          result.translation.trim()
          || (glossSettled.status === "fulfilled" ? glossSettled.value.translation : "");
        if (gloss && !result.translation.trim()) {
          result = { ...result, translation: gloss };
        }

        let bridgeEnglishGloss = "";
        if (!examplesMatchStudy(result, "ku")) {
          try {
            const only = await enrichKuExamplesOnly(
              target,
              nativeLanguage,
              result.translation,
              result.partOfSpeech,
            );
            if (only.length >= 1) {
              result = { ...result, examples: only.slice(0, 3) };
            }
          } catch {
            /* keep whatever we have */
          }
        }

        // If direct KU still failed: invent EN/TR meaning scenes → translate to Kurmanji.
        if (!examplesMatchStudy(result, "ku")) {
          try {
            const bridged = await enrichKuExamplesViaBridge(
              target,
              nativeLanguage,
              result.translation,
              result.partOfSpeech,
            );
            bridgeEnglishGloss = bridged.englishGloss;
            if (bridged.examples.length >= 1) {
              result = { ...result, examples: bridged.examples.slice(0, 3) };
            }
            if (bridged.imageScene && !hasUsableImageScene(result.imageScene)) {
              result = { ...result, imageScene: bridged.imageScene };
            }
          } catch {
            /* keep whatever we have */
          }
        }

        result = polishKuDefinitions(result, target, nativeLanguage);
        result = polishKuExamples(mergeKuExamples(result));
        result = await ensureKuImageScene(result, nativeLanguage, bridgeEnglishGloss);
        // Intentionally skip a third "depth" Groq round-trip here — it delayed chips.
        // Synonyms/usage come from the first enrich JSON when the model includes them.
      } else {
        const started = Date.now();
        try {
          result = await enrichOnce(system, targetLanguage, target, nativeLanguage, false);
        } catch {
          result = normalizeEnrichedWord({}, target);
        }
        // A fast empty dictionary is not a finished card. One strict retry restores
        // meanings, usage and examples. A timed-out first pass is not stacked.
        if (
          targetLanguage === "en"
          && englishBodyMissing(result)
          && Date.now() - started < 11_000
        ) {
          try {
            const again = await enrichOnce(system, targetLanguage, target, nativeLanguage, true);
            result = mergeEnglishEntry(result, again);
          } catch {
            /* keep the first gloss so the word can still be saved */
          }
        }
        if (targetLanguage !== "en" && !isQuality(result, targetLanguage)) {
          try {
            result = await enrichOnce(system, targetLanguage, target, nativeLanguage, true);
          } catch {
            /* keep first */
          }
        }
      }

      if (targetLanguage === "en" && !result.translation.trim()) {
        try {
          const forward = await lookupTranslation(target, "en", nativeLanguage, { allowGroq: false });
          const gloss = forward.translation.trim();
          if (gloss && gloss.toLocaleLowerCase() !== target.toLocaleLowerCase()) {
            result = { ...result, translation: gloss, inputLanguage: result.inputLanguage || "en" };
          } else {
            const back = await lookupTranslation(target, nativeLanguage, "en", { allowGroq: false });
            const head = back.translation.trim();
            if (head && head.toLocaleLowerCase() !== target.toLocaleLowerCase()) {
              result = {
                ...result,
                target: head,
                translation: target,
                inputLanguage: nativeLanguage,
              };
            }
          }
        } catch {
          /* examples can fail; a gloss is enough to save the card */
        }
      }
      if (targetLanguage === "en" && !result.translation.trim()) {
        throw Object.assign(new Error("Incomplete English examples"), { code: "ENRICH_BUSY" });
      }
      const phonetic = targetLanguage === "en" ? "" : await phoneticSafe(result.target, targetLanguage);
      let payload = { ...result, phonetic: phonetic || "" };

      // KU: keep gloss/defs if usable, but never invent template examples.
      if (targetLanguage === "ku" && !isUsable(payload)) {
        payload = kuOfflinePayload(target, nativeLanguage, payload);
      } else if (targetLanguage === "ku") {
        payload = {
          ...payload,
          examples: keepKuExamples(payload.examples, target).slice(0, 3),
        };
      }

      if (!isUsable(payload) && payload.examples.length === 0 && !payload.translation.trim()) {
        // Groq 429 / empty model — soft-fail so the client can retry without a hard 502.
        const err = new Error("Enrichment returned empty dictionary payload.");
        (err as Error & { code?: string }).code = "ENRICH_BUSY";
        throw err;
      }

      // Cache usable KU with at least one example (or full EN quality).
      if (
        isQuality(payload, targetLanguage)
        || (targetLanguage === "ku" && payload.translation && payload.examples.length >= 1)
      ) {
        enrichCache.set(key, { at: Date.now(), data: payload });
      }
      return payload;
    })().finally(() => pending.delete(key));

    pending.set(key, work);
    return NextResponse.json(await work);
  } catch (error) {
    console.error("card-enrich error", error);
    const msg = error instanceof Error ? error.message : String(error || "");
    const busy =
      /429/.test(msg)
      || /503/.test(msg)
      || /ENRICH_BUSY/.test(String((error as { code?: string })?.code || ""))
      || /empty dictionary/.test(msg);
    // Kurmanji: return gloss-only offline (no fake examples) so the UI can retry.
    if (debugStudy === "ku" && debugTarget) {
      const lookup = await lookupTranslation(debugTarget, "ku", debugNative, {
        allowGroq: !busy,
      });
      return NextResponse.json(
        kuOfflinePayload(debugTarget, debugNative, { translation: lookup.translation }),
      );
    }
    if (busy) {
      return NextResponse.json(
        {
          error: "Örnekler hazırlanıyor…",
          code: "ENRICH_BUSY",
          examples: [],
          translation: "",
        },
        { status: 429 },
      );
    }
    // Never expose provider/config jargon to learners — client retries silently.
    return NextResponse.json(
      { error: "Örnekler şu an hazır değil.", code: "ENRICH_FAILED", examples: [], translation: "" },
      { status: 502 },
    );
  }
}
