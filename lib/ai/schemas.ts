export type EnrichedWord = {
  target: string;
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
};

export function normalizeEnrichedWord(value: unknown, target: string): EnrichedWord {
  const item = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const examples = Array.isArray(item.examples) ? item.examples : [];
  return {
    target,
    translation: String(item.translation || ""),
    definition: String(item.definition || ""),
    definitionTurkish: String(item.definitionTurkish || ""),
    partOfSpeech: String(item.partOfSpeech || ""),
    phonetic: String(item.phonetic || ""),
    examples: examples.slice(0, 3).map((example) => {
      const row = example as Record<string, unknown>;
      return {
        english: String(row.english || row.sentence || row.en || row.example || "").trim(),
        turkish: String(row.turkish || row.tr || row.translation || "").trim(),
      };
    }).filter((example) => example.english),
    synonyms: Array.isArray(item.synonyms) ? item.synonyms.map(String).slice(0, 8) : [],
    collocations: Array.isArray(item.collocations) ? item.collocations.map(String).slice(0, 8) : [],
    usageNote: String(item.usageNote || ""),
    usageNoteTurkish: String(item.usageNoteTurkish || ""),
    cefrLevel: String(item.cefrLevel || "B1"),
    imageScene: String(item.imageScene || item.image_scene || "").trim(),
  };
}
