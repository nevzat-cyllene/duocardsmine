/**
 * ORDER sentence scheduler — miss revisit ladder + correct time floor.
 *
 * - Miss / Show answer → resurface at +1 / +4 / +8 / +16 / +32 sentences
 *   (so the next round of 6 includes recent misses).
 * - Correct on a miss ladder → consume due revisits, keep later ones.
 * - Scheduled clean correct → Leitner time floor.
 * - Clean answers in extra practice keep the existing review schedule.
 */

import { REVIEW_INTERVALS_SECONDS } from "@/lib/learning/srs";

/** v4 — miss revisit ladder (1/4/8/16/32); drops v3 3-minute miss lock. */
const KEY = "cyllene-order-srs-v4";
const LEGACY_KEYS = [
  "cyllene-order-srs-v3",
  "cyllene-order-srs-v2",
  "cyllene-order-srs-v1",
  "cyllene-order-seen-v2",
  "cyllene-order-seen-v1",
];

const RECENT_RING = 24;

/** Sentence offsets after a miss (next, 4th, 8th, 16th, 32nd). */
const MISS_REVISIT_OFFSETS = [1, 4, 8, 16, 32] as const;

export type LinkSentenceProgress = {
  norm: string;
  strength: number;
  nextTurn: number;
  dueAt: number;
  lastAt: number;
  lastOutcome: "correct" | "miss";
  /** Absolute session turns when a missed sentence should resurface. */
  revisitTurns: number[];
  snoozedUntil?: number;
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

function missRevisitTurns(fromTurn: number) {
  // fromTurn = turn after the miss is recorded (first return = next sentence).
  return MISS_REVISIT_OFFSETS.map((offset) => fromTurn + offset - 1);
}

function parseProgress(raw: unknown, fallbackNorm: string): LinkSentenceProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<LinkSentenceProgress> & { box?: number };
  const norm = String(row.norm || fallbackNorm || "").trim();
  if (!norm) return null;
  const strength = Math.max(0, Number(row.strength) || Number(row.box) || 0);
  const revisitTurns = Array.isArray(row.revisitTurns)
    ? row.revisitTurns.map((n) => Math.max(0, Number(n) || 0)).filter((n) => n > 0)
    : [];
  return {
    norm,
    strength,
    nextTurn: Math.max(0, Number(row.nextTurn) || 0),
    dueAt: Math.max(0, Number(row.dueAt) || 0),
    lastAt: Math.max(0, Number(row.lastAt) || 0),
    lastOutcome: row.lastOutcome === "miss" ? "miss" : "correct",
    revisitTurns,
    snoozedUntil: Math.max(0, Number(row.snoozedUntil) || 0),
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
  if (strength <= 1) return 18 + randInt(0, 6);
  if (strength === 2) return 36 + randInt(0, 10);
  return 60 + randInt(0, 18);
}

export function correctTimeDueMs(strength: number, now = Date.now()) {
  const box = Math.min(Math.max(1, strength), REVIEW_INTERVALS_SECONDS.length - 1);
  const seconds = REVIEW_INTERVALS_SECONDS[box] ?? REVIEW_INTERVALS_SECONDS[1];
  return now + seconds * 1000;
}

/** @deprecated — miss uses revisit ladder now */
export function missTurnLag() {
  return MISS_REVISIT_OFFSETS[0];
}

export function isLinkMissDue(
  progress: LinkSentenceProgress | null | undefined,
  sessionTurn: number,
) {
  if (!progress || progress.lastOutcome !== "miss") return false;
  const revisits = progress.revisitTurns || [];
  if (revisits.length) return revisits.some((t) => t <= sessionTurn);
  return sessionTurn >= progress.nextTurn;
}

/**
 * Hard gate:
 * - Miss ladder → due on revisit turns (no time lock — must land in next round).
 * - Correct → Leitner time floor.
 */
export function isLinkSentenceEligible(
  progress: LinkSentenceProgress | null | undefined,
  sessionTurn: number,
  now = Date.now(),
) {
  if (!progress) return true;
  if (now < (progress.snoozedUntil || 0)) return false;
  if (progress.lastOutcome === "miss") {
    return isLinkMissDue(progress, sessionTurn);
  }
  if (now < progress.dueAt) return false;
  return true;
}

/** True when time-due / miss-due and inside soft turn preference. */
export function isLinkSentenceTurnReady(
  progress: LinkSentenceProgress | null | undefined,
  sessionTurn: number,
) {
  if (!progress) return true;
  if (progress.lastOutcome === "miss") return isLinkMissDue(progress, sessionTurn);
  return sessionTurn >= progress.nextTurn;
}

/** @deprecated alias — prefer isLinkSentenceEligible */
export function isLinkSentenceDue(
  progress: LinkSentenceProgress | null | undefined,
  now = Date.now(),
) {
  const state = typeof window !== "undefined" ? readLinkSrsState() : empty();
  return isLinkSentenceEligible(progress, state.turn, now);
}

/** Skipping is a break, not a failed recall or a mastered sentence. */
export function skipLinkSentence(norm: string, now = Date.now()) {
  const key = norm.trim();
  if (!key) return;
  const state = readLinkSrsState();
  const previous = state.byNorm[key] || {
    norm: key, strength: 0, nextTurn: 0, dueAt: 0, lastAt: now,
    lastOutcome: "correct" as const, revisitTurns: [],
  };
  state.byNorm[key] = {
    ...previous,
    snoozedUntil: now + 15 * 60 * 1000,
  };
  state.turn += 1;
  writeLinkSrsState(state);
}

export function recordLinkSentenceResult(norm: string, success: boolean, now = Date.now()) {
  const key = (norm || "").trim();
  if (!key) return null;
  const state = readLinkSrsState();
  const prev = state.byNorm[key];
  const turnAfter = state.turn + 1;

  if (!success) {
    const revisits = missRevisitTurns(turnAfter);
    state.byNorm[key] = {
      norm: key,
      strength: 0,
      nextTurn: revisits[0] ?? turnAfter,
      dueAt: now,
      lastAt: now,
      lastOutcome: "miss",
      revisitTurns: revisits,
    };
  } else if (prev && !isLinkSentenceEligible(prev, state.turn, now)) {
    state.byNorm[key] = { ...prev, lastAt: now };
  } else if (prev?.lastOutcome === "miss" && (prev.revisitTurns?.length ?? 0) > 0) {
    // Solved while still on miss ladder → consume due revisits, keep future ones.
    const remaining = prev.revisitTurns.filter((t) => t > turnAfter);
    if (remaining.length) {
      state.byNorm[key] = {
        norm: key,
        strength: 0,
        nextTurn: remaining[0]!,
        dueAt: now,
        lastAt: now,
        lastOutcome: "miss",
        revisitTurns: remaining,
      };
    } else {
      const strength = 1;
      state.byNorm[key] = {
        norm: key,
        strength,
        nextTurn: turnAfter + correctTurnLag(strength),
        dueAt: correctTimeDueMs(strength, now),
        lastAt: now,
        lastOutcome: "correct",
        revisitTurns: [],
      };
    }
  } else {
    const strength = (prev?.strength ?? 0) + 1;
    state.byNorm[key] = {
      norm: key,
      strength,
      nextTurn: turnAfter + correctTurnLag(strength),
      dueAt: correctTimeDueMs(strength, now),
      lastAt: now,
      lastOutcome: "correct",
      revisitTurns: [],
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
  let bestMissTurns: number | null = null;
  for (const row of Object.values(state.byNorm)) {
    if ((row.snoozedUntil || 0) > now) continue;
    if (row.lastOutcome !== "miss") continue;
    const revisits = row.revisitTurns || [];
    const next = revisits.length
      ? Math.min(...revisits.filter((t) => t > state.turn), Number.POSITIVE_INFINITY)
      : row.nextTurn;
    if (!Number.isFinite(next)) continue;
    const turnsLeft = next - state.turn;
    if (turnsLeft > 0 && (bestMissTurns === null || turnsLeft < bestMissTurns)) {
      bestMissTurns = turnsLeft;
    }
  }
  if (bestMissTurns != null && bestMissTurns > 0) return { kind: "turns", n: bestMissTurns };

  let bestTime: number | null = null;
  for (const row of Object.values(state.byNorm)) {
    if (row.lastOutcome === "miss" && (row.snoozedUntil || 0) <= now) continue;
    const timeLeft = Math.max(row.dueAt, row.snoozedUntil || 0) - now;
    if (timeLeft > 0 && (bestTime === null || timeLeft < bestTime)) bestTime = timeLeft;
  }
  if (bestTime != null && bestTime > 0) return { kind: "time", ms: bestTime };

  let bestTurns: number | null = null;
  for (const row of Object.values(state.byNorm)) {
    const turnsLeft = row.nextTurn - state.turn;
    if (turnsLeft > 0 && (bestTurns === null || turnsLeft < bestTurns)) bestTurns = turnsLeft;
  }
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
