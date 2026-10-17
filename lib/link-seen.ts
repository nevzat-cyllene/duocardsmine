/**
 * ORDER sentence scheduler — hybrid turn + time (same idea as FILL).
 *
 * - Correct → long turn lag + Leitner time floor (don’t recycle the same set for days).
 * - Miss / Show answer → back in 7–10 turns.
 * - recentNorms ring blocks immediate re-picks when other sentences exist.
 * - Selection still prefers recently studied cards among eligible sentences.
 */

import { REVIEW_INTERVALS_SECONDS } from "@/lib/learning/srs";

/** v3 — turn+time hybrid; resets stuck v1/v2 time-only cycles. */
const KEY = "cyllene-order-srs-v3";
const LEGACY_KEYS = [
  "cyllene-order-srs-v2",
  "cyllene-order-srs-v1",
  "cyllene-order-seen-v2",
  "cyllene-order-seen-v1",
];

const MISS_LAG_MIN = 7;
const MISS_LAG_MAX = 10;
const RECENT_RING = 24;

export type LinkSentenceProgress = {
  norm: string;
  strength: number;
  nextTurn: number;
  dueAt: number;
  lastAt: number;
  lastOutcome: "correct" | "miss";
};

export type LinkSrsState = {
  turn: number;
  byNorm: Record<string, LinkSentenceProgress>;
  /** Newest last — soft-exclude while alternatives remain. */
  recentNorms: string[];
};

function empty(): LinkSrsState {
  return { turn: 0, byNorm: {}, recentNorms: [] };
}

function randInt(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function parseProgress(raw: unknown, fallbackNorm: string): LinkSentenceProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<LinkSentenceProgress> & { box?: number };
  const norm = String(row.norm || fallbackNorm || "").trim();
  if (!norm) return null;
  // Migrate leftover Leitner `box` → strength if present.
  const strength = Math.max(
    0,
    Number(row.strength) || Number(row.box) || 0,
  );
  return {
    norm,
    strength,
    nextTurn: Math.max(0, Number(row.nextTurn) || 0),
    dueAt: Math.max(0, Number(row.dueAt) || 0),
    lastAt: Math.max(0, Number(row.lastAt) || 0),
    lastOutcome: row.lastOutcome === "miss" ? "miss" : "correct",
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
    const parsed = JSON.parse(raw) as {
      turn?: number;
      byNorm?: Record<string, unknown>;
      recentNorms?: unknown;
    };
    const byNorm: Record<string, LinkSentenceProgress> = {};
    for (const [key, value] of Object.entries(parsed.byNorm || {})) {
      const row = parseProgress(value, key);
      if (row) byNorm[row.norm] = row;
    }
    const recentNorms = Array.isArray(parsed.recentNorms)
      ? parsed.recentNorms.map((n) => String(n || "").trim()).filter(Boolean).slice(-RECENT_RING)
      : [];
    return {
      turn: Math.max(0, Number(parsed.turn) || 0),
      byNorm,
      recentNorms,
    };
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

export function correctTurnLag(strength: number) {
  if (strength <= 1) return 18 + randInt(0, 6); // ~3+ rounds of 6
  if (strength === 2) return 36 + randInt(0, 10);
  return 60 + randInt(0, 18);
}

export function correctTimeDueMs(strength: number, now = Date.now()) {
  const box = Math.min(Math.max(1, strength), REVIEW_INTERVALS_SECONDS.length - 1);
  const seconds = REVIEW_INTERVALS_SECONDS[box] ?? REVIEW_INTERVALS_SECONDS[1];
  return now + seconds * 1000;
}

export function missTurnLag() {
  return randInt(MISS_LAG_MIN, MISS_LAG_MAX);
}

export function isLinkSentenceEligible(
  progress: LinkSentenceProgress | null | undefined,
  sessionTurn: number,
  now = Date.now(),
) {
  if (!progress) return true;
  if (sessionTurn < progress.nextTurn) return false;
  if (now < progress.dueAt) return false;
  return true;
}

/** @deprecated alias — prefer isLinkSentenceEligible */
export function isLinkSentenceDue(
  progress: LinkSentenceProgress | null | undefined,
  now = Date.now(),
) {
  const state = typeof window !== "undefined" ? readLinkSrsState() : empty();
  return isLinkSentenceEligible(progress, state.turn, now);
}

export function recordLinkSentenceResult(norm: string, success: boolean, now = Date.now()) {
  const key = (norm || "").trim();
  if (!key) return null;
  const state = readLinkSrsState();
  const prev = state.byNorm[key];
  const turnAfter = state.turn + 1;

  if (success) {
    const strength = (prev?.strength ?? 0) + 1;
    state.byNorm[key] = {
      norm: key,
      strength,
      nextTurn: turnAfter + correctTurnLag(strength),
      dueAt: correctTimeDueMs(strength, now),
      lastAt: now,
      lastOutcome: "correct",
    };
  } else {
    state.byNorm[key] = {
      norm: key,
      strength: 0,
      nextTurn: turnAfter + missTurnLag(),
      dueAt: now,
      lastAt: now,
      lastOutcome: "miss",
    };
  }

  state.turn = turnAfter;
  const nextRecent = state.recentNorms.filter((n) => n !== key);
  nextRecent.push(key);
  state.recentNorms = nextRecent.slice(-RECENT_RING);
  writeLinkSrsState(state);
  return state.byNorm[key];
}

export function describeSoonestLinkWait(
  now = Date.now(),
): { kind: "turns"; n: number } | { kind: "time"; ms: number } | null {
  const state = readLinkSrsState();
  let bestTurns: number | null = null;
  let bestTime: number | null = null;
  for (const row of Object.values(state.byNorm)) {
    const turnsLeft = row.nextTurn - state.turn;
    if (turnsLeft > 0 && (bestTurns === null || turnsLeft < bestTurns)) bestTurns = turnsLeft;
    const timeLeft = row.dueAt - now;
    if (timeLeft > 0 && (bestTime === null || timeLeft < bestTime)) bestTime = timeLeft;
  }
  if (bestTurns != null && bestTurns > 0) {
    if (bestTime == null || bestTurns * 20_000 < bestTime) {
      return { kind: "turns", n: bestTurns };
    }
  }
  if (bestTime != null && bestTime > 0) return { kind: "time", ms: bestTime };
  if (bestTurns != null && bestTurns > 0) return { kind: "turns", n: bestTurns };
  return null;
}

/** @deprecated */
export function soonestLinkSentenceWaitMs(now = Date.now()): number | null {
  const wait = describeSoonestLinkWait(now);
  if (!wait) return null;
  if (wait.kind === "time") return wait.ms;
  return wait.n * 20_000;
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
