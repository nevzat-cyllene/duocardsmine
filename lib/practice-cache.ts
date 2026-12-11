import type { PracticeCard } from "@/lib/practice-types";

const KEY = "cyllene-practice-cards";
const COMPLETE_AT_KEY = `${KEY}:complete-at`;
const COMPLETE_LANG_KEY = `${KEY}:study-language`;
const SESSION_CACHE_MAX_CHARS = 1_500_000;
const PRACTICE_CACHE_FRESH_MS = 60_000;
const DB_NAME = "cyllene-practice-cache-v1";
const DB_STORE = "decks";

type PersistedDeck = {
  studyLanguage: string;
  savedAt: number;
  cards: PracticeCard[];
};

let memory: PracticeCard[] | null = null;
let completeAt: number | null = null;
let completeLanguage: string | null = null;
let activeLanguage: string | null = null;
let cacheEpoch = 0;
let dbPromise: Promise<IDBDatabase | null> | null = null;
const restoreInFlight = new Map<string, Promise<PracticeCard[] | null>>();

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !window.indexedDB) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: "studyLanguage" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      resolve(null);
    };
    request.onblocked = () => {
      dbPromise = null;
      resolve(null);
    };
  });
  return dbPromise;
}

function persistLargeDeck(cards: PracticeCard[], studyLanguage: string, savedAt: number) {
  const epoch = cacheEpoch;
  void openCacheDb().then((db) => {
    if (!db || epoch !== cacheEpoch) return;
    try {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put({ studyLanguage, savedAt, cards } satisfies PersistedDeck);
    } catch {
      /* session and memory caches remain available */
    }
  });
}

function deletePersistedDeckIfOlder(studyLanguage: string, savedAt: number) {
  const epoch = cacheEpoch;
  void openCacheDb().then((db) => {
    if (!db || epoch !== cacheEpoch) return;
    try {
      const tx = db.transaction(DB_STORE, "readwrite");
      const store = tx.objectStore(DB_STORE);
      const request = store.get(studyLanguage);
      request.onsuccess = () => {
        const current = request.result as PersistedDeck | undefined;
        if (epoch === cacheEpoch && current && current.savedAt <= savedAt) {
          store.delete(studyLanguage);
        }
      };
    } catch {
      /* ignore */
    }
  });
}

function clearPersistedDecks() {
  const epoch = cacheEpoch;
  void openCacheDb().then((db) => {
    if (!db || epoch !== cacheEpoch) return;
    try {
      db.transaction(DB_STORE, "readwrite").objectStore(DB_STORE).clear();
    } catch {
      /* ignore */
    }
  });
}

export function readPracticeCacheSync(): PracticeCard[] | null {
  return memory;
}

export function readPracticeCache(): PracticeCard[] | null {
  if (memory) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    // Large synchronous JSON.parse calls freeze low-memory phones. Large decks
    // stay in memory for in-app navigation and are fetched again after reload.
    if (raw.length > SESSION_CACHE_MAX_CHARS) {
      window.sessionStorage.removeItem(KEY);
      window.sessionStorage.removeItem(COMPLETE_AT_KEY);
      window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
      completeAt = 0;
      completeLanguage = "";
      return null;
    }
    const parsed = JSON.parse(raw) as PracticeCard[];
    if (!Array.isArray(parsed)) return null;
    memory = parsed;
    try {
      activeLanguage = window.sessionStorage.getItem(COMPLETE_LANG_KEY) || null;
    } catch {
      activeLanguage = null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Restore an oversized deck asynchronously from IndexedDB after a page reload. */
export function restorePracticeCache(studyLanguage: string): Promise<PracticeCard[] | null> {
  const language = studyLanguage.trim().toLowerCase();
  if (!language || typeof window === "undefined") return Promise.resolve(null);
  const existing = restoreInFlight.get(language);
  if (existing) return existing;

  const epoch = cacheEpoch;
  const request = openCacheDb().then((db) => {
    if (!db) return null;
    return new Promise<PracticeCard[] | null>((resolve) => {
      try {
        const tx = db.transaction(DB_STORE, "readonly");
        const get = tx.objectStore(DB_STORE).get(language);
        get.onsuccess = () => {
          if (epoch !== cacheEpoch) {
            resolve(null);
            return;
          }
          const entry = get.result as PersistedDeck | undefined;
          if (
            !entry ||
            entry.studyLanguage !== language ||
            !Array.isArray(entry.cards)
          ) {
            resolve(null);
            return;
          }
          if (!activeLanguage || activeLanguage === language) {
            memory = entry.cards;
            completeAt = entry.savedAt;
            completeLanguage = language;
            activeLanguage = language;
          }
          resolve(entry.cards);
        };
        get.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });

  const pending = request.finally(() => {
    if (restoreInFlight.get(language) === pending) restoreInFlight.delete(language);
  });
  restoreInFlight.set(language, pending);
  return pending;
}

export function hasFreshPracticeCache(
  maxAgeMs = PRACTICE_CACHE_FRESH_MS,
  studyLanguage?: string | null,
) {
  if (!memory || typeof window === "undefined") return false;
  if (completeAt === null) {
    try {
      completeAt = Number(window.sessionStorage.getItem(COMPLETE_AT_KEY)) || 0;
      completeLanguage = window.sessionStorage.getItem(COMPLETE_LANG_KEY) || "";
    } catch {
      completeAt = 0;
      completeLanguage = "";
    }
  }
  const age = Date.now() - completeAt;
  const requestedLanguage = studyLanguage?.trim().toLowerCase();
  return completeAt > 0
    && Boolean(completeLanguage)
    && (!requestedLanguage || completeLanguage === requestedLanguage)
    && age >= 0
    && age <= maxAgeMs;
}

function estimateSerializedChars(cards: PracticeCard[]) {
  let size = 2;
  for (const card of cards) {
    size += 192;
    size += (card.notes?.length || 0) * 2;
    size += card.id.length + card.target.length;
    size += (card.translation?.length || 0) + (card.example?.length || 0);
    size += (card.example_translation?.length || 0);
    size += (card.created_at?.length || 0) + (card.updated_at?.length || 0);
    size += (card.last_reviewed_at?.length || 0) + (card.due_at?.length || 0);
    if (size > SESSION_CACHE_MAX_CHARS) return size;
  }
  return size;
}

export function writePracticeCache(cards: PracticeCard[], studyLanguage?: string | null) {
  memory = cards;
  completeAt = Date.now();
  completeLanguage = studyLanguage?.trim().toLowerCase() || "";
  activeLanguage = completeLanguage || null;
  if (typeof window === "undefined") return;
  try {
    if (estimateSerializedChars(cards) > SESSION_CACHE_MAX_CHARS) {
      window.sessionStorage.removeItem(KEY);
      window.sessionStorage.removeItem(COMPLETE_AT_KEY);
      window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
      if (completeLanguage) persistLargeDeck(cards, completeLanguage, completeAt);
      return;
    }
    window.sessionStorage.setItem(KEY, JSON.stringify(cards));
    if (completeLanguage) {
      window.sessionStorage.setItem(COMPLETE_AT_KEY, String(completeAt));
      window.sessionStorage.setItem(COMPLETE_LANG_KEY, completeLanguage);
    } else {
      window.sessionStorage.removeItem(COMPLETE_AT_KEY);
      window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
    }
    if (completeLanguage) deletePersistedDeckIfOlder(completeLanguage, completeAt);
  } catch {
    if (completeLanguage) persistLargeDeck(cards, completeLanguage, completeAt);
    try {
      window.sessionStorage.removeItem(KEY);
      window.sessionStorage.removeItem(COMPLETE_AT_KEY);
      window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
    } catch {
      /* memory still works */
    }
    /* memory still works */
  }
}

export function clearPracticeCache() {
  memory = null;
  completeAt = 0;
  completeLanguage = "";
  activeLanguage = null;
  cacheEpoch += 1;
  restoreInFlight.clear();
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(COMPLETE_AT_KEY);
    window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
  } catch {
    /* ignore */
  }
  clearPersistedDecks();
}

/** Drop a deleted card so ORDER/MATCH/FILL cannot keep serving it from session cache. */
export function removePracticeCacheCard(cardId: string) {
  const current = memory || readPracticeCache();
  if (!current?.length) return;
  const wasFresh = hasFreshPracticeCache(PRACTICE_CACHE_FRESH_MS, completeLanguage);
  const language = completeLanguage;
  writePracticeCache(current.filter((card) => card.id !== cardId), language);
  if (!wasFresh) {
    completeAt = 0;
    try {
      window.sessionStorage.removeItem(COMPLETE_AT_KEY);
      window.sessionStorage.removeItem(COMPLETE_LANG_KEY);
    } catch {
      /* memory still works */
    }
  }
}
