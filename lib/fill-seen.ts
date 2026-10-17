/**
 * FILL word scheduler — hybrid turn + time spacing.
 *
 * Design (game SRS, not full FSRS):
 * - Correct pass → long turn lag + Leitner-ish time floor (don’t recycle soon).
 * - Miss / Show answer → reappear after 7–10 turns (spaced relearning, not massed).
 * - Selection still prefers recently studied cards among eligible ones.
 */

import { REVIEW_INTERVALS_SECONDS } from "@/lib/learning/srs";

const KEY = "cyllene-fill-srs-v1";

const MISS_LAG_MIN = 7;
const MISS_LAG_MAX = 10;

export type FillWordProgress = {
  cardId: string;
  /** Consecutive clean successes; reset on miss. */
  strength: number;
  /** Earliest session turn when this word may appear again. */
  nextTurn: number;
  /** Time floor (ms) — mainly for correct items across sessions. */
  dueAt: number;
  lastAt: number;
  lastOutcome: "correct" | "miss";
};

export type FillSrsState = {
  /** Monotonic counter: +1 per finished FILL word. */
  turn: number;
  byId: Record<string, FillWordProgress>;
};

function empty(): FillSrsState {
  return { turn: 0, byId: {} };
}

function randInt(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function parseProgress(raw: unknown, fallbackId: string): FillWordProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<FillWordProgress>;
  const cardId = String(row.cardId || fallbackId || "").trim();
  if (!cardId) return null;
  return {
    cardId,
    strength: Math.max(0, Number(row.strength) || 0),
    nextTurn: Math.max(0, Number(row.nextTurn) || 0),
    dueAt: Math.max(0, Number(row.dueAt) || 0),
    lastAt: Math.max(0, Number(row.lastAt) || 0),
    lastOutcome: row.lastOutcome === "miss" ? "miss" : "correct",
  };
}

export function readFillSrsState(): FillSrsState {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as { turn?: number; byId?: Record<string, unknown> };
    const byId: Record<string, FillWordProgress> = {};
    for (const [id, value] of Object.entries(parsed.byId || {})) {
      const row = parseProgress(value, id);
      if (row) byId[row.cardId] = row;
    }
    return { turn: Math.max(0, Number(parsed.turn) || 0), byId };
  } catch {
    return empty();
  }
}

export function writeFillSrsState(state: FillSrsState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

/** Turn lag after a successful fill — grows with consecutive strength. */
export function correctTurnLag(strength: number) {
  if (strength <= 1) return 22 + randInt(0, 6); // ~1 round of 9 × 2.5
  if (strength === 2) return 40 + randInt(0, 10);
  return 70 + randInt(0, 20);
}

/** Time floor after correct (Leitner ladder from box 1+). */
export function correctTimeDueMs(strength: number, now = Date.now()) {
  const box = Math.min(Math.max(1, strength), REVIEW_INTERVALS_SECONDS.length - 1);
  const seconds = REVIEW_INTERVALS_SECONDS[box] ?? REVIEW_INTERVALS_SECONDS[1];
  return now + seconds * 1000;
}

export function missTurnLag() {
  return randInt(MISS_LAG_MIN, MISS_LAG_MAX);
}

export function isFillWordEligible(
  progress: FillWordProgress | null | undefined,
  sessionTurn: number,
  now = Date.now(),
) {
  if (!progress) return true;
  if (sessionTurn < progress.nextTurn) return false;
  if (now < progress.dueAt) return false;
  return true;
}

/**
 * Record one FILL word outcome and advance the session turn.
 * `success` = typed correctly (hints ok). Miss = Show answer / max wrongs.
 */
export function recordFillWordResult(cardId: string, success: boolean, now = Date.now()) {
  const id = (cardId || "").trim();
  if (!id) return null;
  const state = readFillSrsState();
  const prev = state.byId[id];
  const turnAfter = state.turn + 1;

  if (success) {
    const strength = (prev?.strength ?? 0) + 1;
    state.byId[id] = {
      cardId: id,
      strength,
      nextTurn: turnAfter + correctTurnLag(strength),
      dueAt: correctTimeDueMs(strength, now),
      lastAt: now,
      lastOutcome: "correct",
    };
  } else {
    state.byId[id] = {
      cardId: id,
      strength: 0,
      nextTurn: turnAfter + missTurnLag(),
      dueAt: now,
      lastAt: now,
      lastOutcome: "miss",
    };
  }

  state.turn = turnAfter;
  writeFillSrsState(state);
  return state.byId[id];
}

/** Human-readable soonest wait among blocked words, or null. */
export function describeSoonestFillWait(
  now = Date.now(),
): { kind: "turns"; n: number } | { kind: "time"; ms: number } | null {
  const state = readFillSrsState();
  let bestTurns: number | null = null;
  let bestTime: number | null = null;
  for (const row of Object.values(state.byId)) {
    const turnsLeft = row.nextTurn - state.turn;
    if (turnsLeft > 0) {
      if (bestTurns === null || turnsLeft < bestTurns) bestTurns = turnsLeft;
    }
    const timeLeft = row.dueAt - now;
    if (timeLeft > 0) {
      if (bestTime === null || timeLeft < bestTime) bestTime = timeLeft;
    }
  }
  // Prefer turn waits (miss relearn) when both exist and turn wait is shorter conceptually.
  if (bestTurns != null && bestTurns > 0) {
    if (bestTime == null || bestTurns * 15_000 < bestTime) {
      return { kind: "turns", n: bestTurns };
    }
  }
  if (bestTime != null && bestTime > 0) return { kind: "time", ms: bestTime };
  if (bestTurns != null && bestTurns > 0) return { kind: "turns", n: bestTurns };
  return null;
}
