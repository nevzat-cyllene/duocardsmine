/**
 * ORDER sentence SRS — same Leitner ladder as cards (90s → 30m → 12h → 2d → …).
 * Persisted in localStorage so correct sentences stay out until due again.
 */

import { calculateNextReview } from "@/lib/learning/srs";

const KEY = "cyllene-order-srs-v1";
const LEGACY_V2 = "cyllene-order-seen-v2";
const LEGACY_V1 = "cyllene-order-seen-v1";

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

export function readLinkSrsState(): LinkSrsState {
  if (typeof window === "undefined") return empty();
  try {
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
  if (!progress) return true; // never seen → available
  return progress.dueAt <= now;
}

/** Clear legacy session lists + current SRS (settings / debug). */
export function clearLinkSeenIds() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
    window.sessionStorage.removeItem(LEGACY_V2);
    window.sessionStorage.removeItem(LEGACY_V1);
  } catch {
    /* ignore */
  }
}

/* ——— backward-compatible stubs (old call sites) ——— */

/** @deprecated use readLinkSrsState */
export function readLinkSeenState() {
  const srs = readLinkSrsState();
  return {
    cardIds: [] as string[],
    sentences: Object.keys(srs.byNorm),
  };
}

/** @deprecated no-op for round start — SRS updates on sentence finish */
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
