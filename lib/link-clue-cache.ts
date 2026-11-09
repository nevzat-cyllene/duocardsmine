import {
  collectLinkExamplePairs,
  isUsableLinkClue,
  normalizeLinkAnswer,
  type LinkLangOpts,
} from "@/lib/link-puzzle";
import type { PracticeCard } from "@/lib/practice-types";

/** v2: quality-gated clues (rejects definition mush cached in v1). */
const KEY = "cyllene-order-clue-v2";

type ClueMap = Record<string, string>;

function mapKey(norm: string, native: string) {
  return `${(native || "tr").toLowerCase()}|${norm}`;
}

function readMap(): ClueMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ClueMap;
  } catch {
    return {};
  }
}

function writeMap(map: ClueMap) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* quota */
  }
}

export function readCachedLinkClue(sentence: string, native: string): string {
  const norm = normalizeLinkAnswer(sentence);
  if (!norm) return "";
  const cached = (readMap()[mapKey(norm, native)] || "").trim();
  return isUsableLinkClue(cached) ? cached : "";
}

export function writeCachedLinkClue(sentence: string, native: string, clue: string) {
  const norm = normalizeLinkAnswer(sentence);
  const text = clue.trim();
  if (!norm || !isUsableLinkClue(text)) return;
  const map = readMap();
  map[mapKey(norm, native)] = text;
  writeMap(map);
}

async function translateOnce(text: string, fromLang: string, toLang: string): Promise<string> {
  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(14000),
    body: JSON.stringify({
      text,
      from: fromLang || "en",
      to: toLang || "tr",
    }),
  });
  if (!response.ok) return "";
  const data = (await response.json()) as { translation?: string };
  return String(data.translation || "").trim().replace(/\s+/g, " ");
}

/** Translate example sentence → native clue; session-cached. Retries once on empty/junk. */
export async function ensureLinkSentenceClue(
  sentence: string,
  fromLang: string,
  toLang: string,
): Promise<string> {
  const text = sentence.trim();
  if (!text) return "";
  const cached = readCachedLinkClue(text, toLang);
  if (cached) return cached;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const clue = await translateOnce(text, fromLang, toLang);
      if (!clue || !isUsableLinkClue(clue)) continue;
      writeCachedLinkClue(text, toLang, clue);
      return clue;
    } catch {
      /* retry */
    }
  }
  return "";
}

/** Seed session cache from card/dict bilingual examples (no network). */
export function seedLinkCluesFromCards(cards: PracticeCard[], opts: LinkLangOpts = {}) {
  if (typeof window === "undefined") return;
  const native = opts.nativeLanguage || "tr";
  for (const card of cards) {
    for (const pair of collectLinkExamplePairs(card, opts)) {
      if (pair.turkish) writeCachedLinkClue(pair.english, native, pair.turkish);
    }
  }
}

/**
 * Background: seed bilingual clues, then translate a limited set of missing ones
 * so ORDER can open with the native line already painted.
 */
export async function prewarmLinkCluesFromCards(
  cards: PracticeCard[],
  fromLang: string,
  toLang: string,
  limit = 28,
): Promise<void> {
  if (typeof window === "undefined" || !cards.length) return;
  const opts: LinkLangOpts = { nativeLanguage: toLang, targetLanguage: fromLang };
  seedLinkCluesFromCards(cards, opts);

  const missing: string[] = [];
  const seen = new Set<string>();
  for (const card of cards) {
    for (const pair of collectLinkExamplePairs(card, opts)) {
      const norm = normalizeLinkAnswer(pair.english);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      if (pair.turkish || readCachedLinkClue(pair.english, toLang)) continue;
      missing.push(pair.english);
      if (missing.length >= limit) break;
    }
    if (missing.length >= limit) break;
  }

  const concurrency = 4;
  for (let i = 0; i < missing.length; i += concurrency) {
    const batch = missing.slice(i, i + concurrency);
    await Promise.all(batch.map((sentence) => ensureLinkSentenceClue(sentence, fromLang, toLang)));
  }
}
