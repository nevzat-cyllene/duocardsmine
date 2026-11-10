import { buildIconMeaningHint, resolveIconKey } from "@/lib/card-icon";
import { sanitizeExamplePair } from "@/lib/example-safety";

export type EnrichedWord = {
  target: string;
  /** Detected language of the text entered in the target box. */
  inputLanguage?: string;
  translation: string;
  definition: string;
  definitionTurkish: string;
  partOfSpeech: string;
  phonetic: string;
  examples: Array<{ english: string; turkish: string }>;
  synonyms: string[];
  collocations: string[];
  usageNote: string;
  usageNoteTurkish: string;
  cefrLevel: string;
  /** Short concrete visual scene for an educational flashcard illustration (no text). */
  imageScene: string;
  /** Lucide name from the closed card-icon set. */
  iconKey: string;
};

function pickString(item: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function normalizeEnrichedWord(
  value: unknown,
  target: string,
  options?: { acceptModelTarget?: boolean },
): EnrichedWord {
  const item = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const resolvedTarget = options?.acceptModelTarget
    ? pickString(item, ["target", "headword", "englishTarget"]) || target
    : target;
  const examples = Array.isArray(item.examples) ? item.examples : [];
  const synonyms = Array.isArray(item.synonyms)
    ? item.synonyms
    : Array.isArray(item.synonym)
      ? item.synonym
      : [];
  return {
    target: resolvedTarget,
    inputLanguage: pickString(item, ["inputLanguage", "input_language", "detectedLanguage"]),
    translation: pickString(item, ["translation", "translationTurkish", "turkish", "meaningTurkish"]),
    definition: pickString(item, ["definition", "meaning", "definitionEnglish", "meaningEnglish", "explanation"]),
    definitionTurkish: pickString(item, ["definitionTurkish", "meaningTurkish", "definitionTr", "meaningTr", "turkishDefinition"]),
    partOfSpeech: pickString(item, ["partOfSpeech", "part_of_speech", "pos"]),
    phonetic: pickString(item, ["phonetic"]),
    examples: examples.slice(0, 3).map((example) => {
      const row = example as Record<string, unknown>;
      // "english" = sentence in the study/target language (historical field name).
      // "turkish" = gloss in the learner's native language.
      const raw = {
        english: String(
          row.english
            || row.sentence
            || row.en
            || row.example
            || row.target
            || row.source
            || row.kurdish
            || row.ku
            || row.original
            || "",
        ).trim(),
        turkish: String(
          row.turkish
            || row.tr
            || row.translation
            || row.native
            || row.gloss
            || row.meaning
            || "",
        ).trim(),
      };
      return sanitizeExamplePair(
        raw.english,
        raw.turkish,
        resolvedTarget,
        pickString(item, ["translation", "translationTurkish", "turkish", "meaningTurkish"]),
      );
    }).filter((example) => example.english),
    synonyms: synonyms.map(String).filter(Boolean).slice(0, 8),
    collocations: Array.isArray(item.collocations) ? item.collocations.map(String).slice(0, 8) : [],
    usageNote: pickString(item, ["usageNote", "usage", "howToUse", "usageEnglish"]),
    usageNoteTurkish: pickString(item, ["usageNoteTurkish", "usageTurkish", "howToUseTurkish", "usageTr"]),
    cefrLevel: pickString(item, ["cefrLevel", "cefr"]) || "B1",
    imageScene: pickString(item, ["imageScene", "image_scene", "scene"]),
    iconKey: resolveIconKey(
      pickString(item, ["iconKey", "icon_key", "icon"]),
      resolvedTarget,
      // Gloss first so KU/TR study words resolve icons like English lemmas.
      buildIconMeaningHint(
        pickString(item, ["translation", "translationTurkish", "turkish"]),
        pickString(item, ["definitionTurkish", "meaningTurkish", "definitionTr", "meaningTr", "turkishDefinition"]),
        pickString(item, ["definition", "meaning", "definitionEnglish", "meaningEnglish", "explanation"]),
      ),
    ),
  };
}
