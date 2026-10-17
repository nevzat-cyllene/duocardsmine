/**
 * ORDER sentence SRS — same Leitner ladder as cards (90s → 30m → 12h → 2d → …).
 * Persisted in localStorage so correct sentences stay out until due again.
 */

import { calculateNextReview } from "@/lib/learning/srs";

/** v2 — reset after waiting-filler bug recycled the same round immediately. */
const KEY = "cyllene-order-srs-v2";
const LEGACY_KEYS = [
  "cyllene-order-srs-v1",
  "cyllene-order-seen-v2",
  "cyllene-order-seen-v1",
];

export type LinkSentenceProgress = {
  norm: string;
  box: number;
  dueAt: number;
  lastAt: number;
};

export type LinkSrsState = {
  byNorm: Record<string, LinkSentenceProgress>;
};

function empty(): LinkSrsState {
  return { byNorm: {} };
}

function parseProgress(raw: unknown): LinkSentenceProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<LinkSentenceProgress>;
  const norm = String(row.norm || "").trim();
  if (!norm) return null;
  return {
    norm,
    box: Math.max(0, Number(row.box) || 0),
    dueAt: Math.max(0, Number(row.dueAt) || 0),
    lastAt: Math.max(0, Number(row.lastAt) || 0),
  };
}

function purgeLegacy() {
  if (typeof window === "undefined") return;
  for (const key of LEGACY_KEYS) {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

export function readLinkSrsState(): LinkSrsState {
  if (typeof window === "undefined") return empty();
  try {
    purgeLegacy();
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as { byNorm?: Record<string, unknown> };
    const byNorm: Record<string, LinkSentenceProgress> = {};
    for (const [key, value] of Object.entries(parsed.byNorm || {})) {
      const row = parseProgress({ ...(value as object), norm: key });
      if (row) byNorm[row.norm] = row;
    }
    return { byNorm };
  } catch {
    return empty();
  }
}

export function writeLinkSrsState(state: LinkSrsState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function readLinkSentenceProgress(norm: string): LinkSentenceProgress | null {
  const key = (norm || "").trim();
  if (!key) return null;
  return readLinkSrsState().byNorm[key] || null;
}

/** Record one ORDER sentence outcome — advances or resets the Leitner box. */
export function recordLinkSentenceResult(norm: string, success: boolean, now = Date.now()) {
  const key = (norm || "").trim();
  if (!key) return;
  const state = readLinkSrsState();
  const prev = state.byNorm[key];
  const previousBox = prev?.box ?? 0;
  const next = calculateNextReview(previousBox, success ? "correct" : "again", new Date(now));
  state.byNorm[key] = {
    norm: key,
    box: next.nextBox,
    dueAt: next.dueAt.getTime(),
    lastAt: now,
  };
  writeLinkSrsState(state);
  return state.byNorm[key];
}

export function isLinkSentenceDue(progress: LinkSentenceProgress | null | undefined, now = Date.now()) {
  if (!progress) return true;
  return progress.dueAt <= now;
}

/** Soonest future due among waiting sentences (ms from now), or null. */
export function soonestLinkSentenceWaitMs(now = Date.now()): number | null {
  const state = readLinkSrsState();
  let best: number | null = null;
  for (const row of Object.values(state.byNorm)) {
    const wait = row.dueAt - now;
    if (wait <= 0) continue;
    if (best === null || wait < best) best = wait;
  }
  return best;
}

export function clearLinkSeenIds() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
    purgeLegacy();
  } catch {
    /* ignore */
  }
}

/** @deprecated */
export function readLinkSeenState() {
  const srs = readLinkSrsState();
  return { cardIds: [] as string[], sentences: Object.keys(srs.byNorm) };
}

/** @deprecated */
export function rememberLinkRound(_cardIds: string[], _sentenceNorms: string[]) {
  return readLinkSeenState();
}

/** @deprecated */
export function readLinkSeenIds(): string[] {
  return [];
}

/** @deprecated */
export function rememberLinkSeenIds(_ids: string[]) {
  return [] as string[];
}
