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
const PREWARM_CARD_LIMIT = 400;
const PREWARM_CLUE_LIMIT = 12;
const MAX_CACHED_CLUES = 2_000;
const MAX_CACHE_CHARS = 1_500_000;
const clueInFlight = new Map<string, Promise<string>>();
const prewarmInFlight = new WeakMap<PracticeCard[], Map<string, Promise<void>>>();

let cachedMap: ClueMap | null = null;
let cachedRaw: string | null | undefined;

function mapKey(norm: string, native: string) {
  return `${(native || "tr").toLowerCase()}|${norm}`;
}

function trimMap(map: ClueMap) {
  const keys = Object.keys(map);
  const excess = keys.length - MAX_CACHED_CLUES;
  for (let i = 0; i < excess; i += 1) delete map[keys[i]];
}

function readMap(): ClueMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (cachedMap && raw === cachedRaw) return cachedMap;
    if (!raw) {
      cachedRaw = null;
      cachedMap = {};
      return cachedMap;
    }
    if (raw.length > MAX_CACHE_CHARS) {
      window.sessionStorage.removeItem(KEY);
      cachedRaw = null;
      cachedMap = {};
      return cachedMap;
    }
    const parsed = JSON.parse(raw) as ClueMap;
    cachedRaw = raw;
    cachedMap = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    const overLimit = Object.keys(cachedMap).length > MAX_CACHED_CLUES;
    trimMap(cachedMap);
    if (overLimit) writeMap(cachedMap);
    return cachedMap;
  } catch {
    return cachedMap || {};
  }
}

function writeMap(map: ClueMap) {
  if (typeof window === "undefined") return;
  cachedMap = map;
  try {
    const raw = JSON.stringify(map);
    window.sessionStorage.setItem(KEY, raw);
    cachedRaw = raw;
  } catch {
    /* quota */
  }
}

/** Snapshot cached clues once when scanning a large candidate list. */
export function readCachedLinkClueMap(native: string): Map<string, string> {
  const prefix = `${(native || "tr").toLowerCase()}|`;
  const snapshot = new Map<string, string>();
  for (const [key, value] of Object.entries(readMap())) {
    if (!key.startsWith(prefix) || typeof value !== "string" || !isUsableLinkClue(value)) continue;
    snapshot.set(key.slice(prefix.length), value.trim());
  }
  return snapshot;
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
  const key = mapKey(norm, native);
  if (map[key] === text) return;
  map[key] = text;
  trimMap(map);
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
export function ensureLinkSentenceClue(
  sentence: string,
  fromLang: string,
  toLang: string,
): Promise<string> {
  const text = sentence.trim();
  if (!text) return Promise.resolve("");
  const cached = readCachedLinkClue(text, toLang);
  if (cached) return Promise.resolve(cached);

  const norm = normalizeLinkAnswer(text);
  const key = mapKey(norm, toLang);
  const pending = clueInFlight.get(key);
  if (pending) return pending;

  const request = (async () => {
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
  })();

  clueInFlight.set(key, request);
  const clearPending = () => {
    if (clueInFlight.get(key) === request) clueInFlight.delete(key);
  };
  void request.then(clearPending, clearPending);
  return request;
}

/** Seed session cache from card/dict bilingual examples (no network). */
export function seedLinkCluesFromCards(cards: PracticeCard[], opts: LinkLangOpts = {}) {
  if (typeof window === "undefined") return;
  const native = opts.nativeLanguage || "tr";
  const map = readMap();
  let changed = false;
  for (const card of cards) {
    for (const pair of collectLinkExamplePairs(card, opts)) {
      const text = pair.turkish.trim();
      if (!text || !isUsableLinkClue(text)) continue;
      const key = mapKey(normalizeLinkAnswer(pair.english), native);
      if (map[key] === text) continue;
      map[key] = text;
      changed = true;
    }
  }
  if (changed) {
    trimMap(map);
    writeMap(map);
  }
}

/**
 * Background: seed bilingual clues, then translate a limited set of missing ones
 * so ORDER can open with the native line already painted.
 */
export function prewarmLinkCluesFromCards(
  cards: PracticeCard[],
  fromLang: string,
  toLang: string,
  limit = PREWARM_CLUE_LIMIT,
): Promise<void> {
  if (typeof window === "undefined" || !cards.length) return Promise.resolve();
  const taskKey = `${fromLang.toLowerCase()}|${toLang.toLowerCase()}|${limit}`;
  let tasks = prewarmInFlight.get(cards);
  const existing = tasks?.get(taskKey);
  if (existing) return existing;
  if (!tasks) {
    tasks = new Map();
    prewarmInFlight.set(cards, tasks);
  }

  const task = prewarmLinkCluesImpl(cards, fromLang, toLang, limit).catch(() => undefined);
  tasks.set(taskKey, task);
  return task;
}

async function prewarmLinkCluesImpl(
  cards: PracticeCard[],
  fromLang: string,
  toLang: string,
  limit: number,
): Promise<void> {
  // Let navigation/paint run first, then warm only the most likely ORDER pool.
  await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  const opts: LinkLangOpts = { nativeLanguage: toLang, targetLanguage: fromLang };
  const warmCards = cards.slice(0, PREWARM_CARD_LIMIT);
  seedLinkCluesFromCards(warmCards, opts);

  const missing: string[] = [];
  const seen = new Set<string>();
  const cached = readCachedLinkClueMap(toLang);
  for (const card of warmCards) {
    for (const pair of collectLinkExamplePairs(card, opts)) {
      const norm = normalizeLinkAnswer(pair.english);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      if (pair.turkish || cached.has(norm)) continue;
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
