import type { LearnCard } from "@/lib/learn-types";
import { readCardContent } from "@/lib/card-content";

export type WordDetail = {
  definitionTurkish?: string | null;
  studyLanguage?: string;
  target: string;
  definition: string | null;
  translation: string | null;
  usageNote: string | null;
  usageNoteTurkish?: string | null;
  synonyms: string[];
  examples: Array<string | { english: string; turkish?: string }>;
  partOfSpeech?: string | null;
};

export type EnrichedPayload = {
  target?: string;
  inputLanguage?: string;
  definition?: string;
  definitionTurkish?: string;
  usageNote?: string;
  usageNoteTurkish?: string;
  synonyms?: string[];
  examples?: Array<{ english?: string; turkish?: string }>;
  imageScene?: string;
  iconKey?: string;
  partOfSpeech?: string;
  translation?: string;
};

const CLIENT_KEY = "wordnest-dict-cache-v5";

type CacheMap = Record<string, EnrichedPayload & { at?: number }>;

function cacheKey(target: string, native: string, study: string) {
  return `${study === "en" ? "en-v2|" : ""}${native}|${study}|${target.normalize("NFKC").trim().toLocaleLowerCase("en-US")}`;
}

function splitUsage(note: string | null | undefined) {
  if (!note) return { en: "", tr: "" };
  const parts = note
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return { en: parts[0] || "", tr: parts[1] || "" };
}

/** Build a usable dictionary payload from fields already saved on the card. */
export function enrichFromLearnCard(card: LearnCard): EnrichedPayload {
  const stored = readCardContent(card.notes, card.target);
  const usage = splitUsage(card.usage_note);
  const examples: Array<{ english: string; turkish: string }> = [];
  if ((card.example || "").trim()) {
    examples.push({
      english: card.example!.trim(),
      turkish: (card.example_translation || "").trim(),
    });
  }
  const definition = (card.definition || "").trim();
  return {
    definition,
    definitionTurkish: stored?.definitionTurkish || (card.study_language === "en" ? "" : definition),
    translation: (card.translation || "").trim(),
    usageNote: usage.en,
    usageNoteTurkish: usage.tr || usage.en,
    synonyms: Array.isArray(card.synonyms) ? card.synonyms.map(String).filter(Boolean) : [],
    examples: stored?.examples.length ? stored.examples : examples,
    partOfSpeech: "",
  };
}

export function enrichFromWordDetail(word: WordDetail): EnrichedPayload {
  const examples = (word.examples || [])
    .map((item) => {
      if (typeof item === "string") {
        return { english: item.trim(), turkish: "" };
      }
      return {
        english: String(item.english || "").trim(),
        turkish: String(item.turkish || "").trim(),
      };
    })
    .filter((item) => item.english);

  const definition = (word.definition || "").trim();
  return {
    definition,
    definitionTurkish: word.definitionTurkish || (word.studyLanguage === "en" ? "" : definition),
    translation: (word.translation || "").trim(),
    usageNote: (word.usageNote || "").trim(),
    usageNoteTurkish: (word.usageNoteTurkish || word.usageNote || "").trim(),
    synonyms: (word.synonyms || []).map(String).filter(Boolean),
    examples,
    partOfSpeech: (word.partOfSpeech || "").trim(),
  };
}

/** Enough content to show the dictionary sheet without waiting on Groq. */
export function isUsableDictionary(data: EnrichedPayload | null | undefined) {
  if (!data) return false;
  // Reject known Kurmanji meta-stubs so the UI re-fetches real examples.
  const stubby = (data.examples || []).some((ex) => {
    const t = (ex.english || "").toLocaleLowerCase("tr-TR");
    return (
      /di axaftina rojane de em pir caran gotina/.test(t)
      || /wateya wê zelal e/.test(t)
      || /ne tenê peyvek e/.test(t)
      || /dayika min .+ anî malê/.test(t)
      || /zarokan pirsî/.test(t)
      || /hevalê min got ku .+ gelekî pêwîst e/.test(t)
    );
  });
  if (stubby) return false;
  const def =
    (data.definitionTurkish || "").trim().length >= 6
    || (data.definition || "").trim().length >= 6
    || (data.translation || "").trim().length >= 1;
  const examples = (data.examples || []).some(
    (ex) => (ex.english || "").trim().length >= 3,
  );
  return def || examples || (data.synonyms || []).length > 0;
}

export function readClientDict(
  target: string,
  native: string,
  study: string,
): EnrichedPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CLIENT_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as CacheMap;
    const hit = map[cacheKey(target, native, study)];
    return hit && isUsableDictionary(hit) ? hit : null;
  } catch {
    return null;
  }
}

export function writeClientDict(
  target: string,
  native: string,
  study: string,
  data: EnrichedPayload,
) {
  if (typeof window === "undefined" || !isUsableDictionary(data)) return;
  try {
    const raw = window.sessionStorage.getItem(CLIENT_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as CacheMap;
    map[cacheKey(target, native, study)] = { ...data, at: Date.now() };
    window.sessionStorage.setItem(CLIENT_KEY, JSON.stringify(map));
  } catch {
    /* quota */
  }
}
