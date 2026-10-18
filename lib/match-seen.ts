/**
 * MATCH scheduler:
 * - Misses jump the queue and revisit at +1 / +5 / +10 / +20 rounds
 * - Correct → stay out until fresh/miss pool empty, then 2h → 12h → 24h…
 * - Skip LEARNED / long-interval flashcard progress (enforced in match-puzzle)
 */

/** v2 — miss revisit ladder + miss-first picking. */
const KEY = "cyllene-match-srs-v2";
const LEGACY_KEYS = ["cyllene-match-srs-v1"];

/** After correct matches: 2h → 12h → 24h → 2d → 7d */
const CORRECT_INTERVALS_SEC = [
  2 * 60 * 60,
  12 * 60 * 60,
  24 * 60 * 60,
  2 * 24 * 60 * 60,
  7 * 24 * 60 * 60,
] as const;

/** Round offsets after a miss (next, 5th, 10th, 20th). */
const MISS_REVISIT_OFFSETS = [1, 5, 10, 20] as const;

export type MatchWordProgress = {
  cardId: string;
  strength: number;
  nextTurn: number;
  dueAt: number;
  lastAt: number;
  lastOutcome: "correct" | "miss";
  /** Absolute session turns when a missed word should resurface. */
  revisitTurns: number[];
};

export type MatchSrsState = {
  turn: number;
  byId: Record<string, MatchWordProgress>;
};

function empty(): MatchSrsState {
  return { turn: 0, byId: {} };
}

function purgeLegacy() {
  if (typeof window === "undefined") return;
  for (const key of LEGACY_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

function parseProgress(raw: unknown, fallbackId: string): MatchWordProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<MatchWordProgress>;
  const cardId = String(row.cardId || fallbackId || "").trim();
  if (!cardId) return null;
  const revisitTurns = Array.isArray(row.revisitTurns)
    ? row.revisitTurns.map((n) => Math.max(0, Number(n) || 0)).filter((n) => n > 0)
    : [];
  return {
    cardId,
    strength: Math.max(0, Number(row.strength) || 0),
    nextTurn: Math.max(0, Number(row.nextTurn) || 0),
    dueAt: Math.max(0, Number(row.dueAt) || 0),
    lastAt: Math.max(0, Number(row.lastAt) || 0),
    lastOutcome: row.lastOutcome === "miss" ? "miss" : "correct",
    revisitTurns,
  };
}

export function readMatchSrsState(): MatchSrsState {
  if (typeof window === "undefined") return empty();
  try {
    purgeLegacy();
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as { turn?: number; byId?: Record<string, unknown> };
    const byId: Record<string, MatchWordProgress> = {};
    for (const [id, value] of Object.entries(parsed.byId || {})) {
      const row = parseProgress(value, id);
      if (row) byId[row.cardId] = row;
    }
    return { turn: Math.max(0, Number(parsed.turn) || 0), byId };
  } catch {
    return empty();
  }
}

export function writeMatchSrsState(state: MatchSrsState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function correctTimeDueMs(strength: number, now = Date.now()) {
  const idx = Math.min(Math.max(0, strength - 1), CORRECT_INTERVALS_SEC.length - 1);
  return now + CORRECT_INTERVALS_SEC[idx]! * 1000;
}

function missRevisitTurns(fromTurn: number) {
  // fromTurn = turn after the round advances (first return = next round).
  return MISS_REVISIT_OFFSETS.map((offset) => fromTurn + offset - 1);
}

/** Never successfully cleared in MATCH (or still on a miss revisit ladder). */
export function isMatchFresh(progress: MatchWordProgress | null | undefined) {
  if (!progress) return true;
  if (progress.lastOutcome === "miss") return true;
  return progress.strength <= 0;
}

export function isMatchMiss(progress: MatchWordProgress | null | undefined) {
  return Boolean(progress && progress.lastOutcome === "miss");
}

export function isMatchWordDue(
  progress: MatchWordProgress | null | undefined,
  sessionTurn: number,
  now = Date.now(),
) {
  if (!progress) return true;
  if (progress.lastOutcome === "miss") {
    const revisits = progress.revisitTurns || [];
    if (revisits.length) return revisits.some((t) => t <= sessionTurn);
    return sessionTurn >= progress.nextTurn && now >= progress.dueAt;
  }
  if (sessionTurn < progress.nextTurn) return false;
  if (now < progress.dueAt) return false;
  return true;
}

/**
 * Record one round of outcomes in a single write (avoids clobbering in a loop).
 * `success` = clean match (no wrong tap on that card this round).
 */
export function recordMatchRoundResults(
  results: Array<{ cardId: string; success: boolean }>,
  now = Date.now(),
) {
  const state = readMatchSrsState();
  const turnNow = state.turn;
  const turnAfterAdvance = turnNow + 1;

  for (const { cardId, success } of results) {
    const id = (cardId || "").trim();
    if (!id) continue;
    const prev = state.byId[id];

    if (!success) {
      const revisits = missRevisitTurns(turnAfterAdvance);
      state.byId[id] = {
        cardId: id,
        strength: 0,
        nextTurn: revisits[0] ?? turnAfterAdvance,
        dueAt: now,
        lastAt: now,
        lastOutcome: "miss",
        revisitTurns: revisits,
      };
      continue;
    }

    // Clean solve while still on miss ladder → consume due revisits, keep future ones.
    if (prev?.lastOutcome === "miss" && (prev.revisitTurns?.length ?? 0) > 0) {
      const remaining = prev.revisitTurns.filter((t) => t > turnAfterAdvance);
      if (remaining.length) {
        state.byId[id] = {
          cardId: id,
          strength: 0,
          nextTurn: remaining[0]!,
          dueAt: now,
          lastAt: now,
          lastOutcome: "miss",
          revisitTurns: remaining,
        };
        continue;
      }
    }

    const strength = (prev?.lastOutcome === "miss" ? 0 : prev?.strength ?? 0) + 1;
    state.byId[id] = {
      cardId: id,
      strength,
      nextTurn: turnAfterAdvance,
      dueAt: correctTimeDueMs(strength, now),
      lastAt: now,
      lastOutcome: "correct",
      revisitTurns: [],
    };
  }

  state.turn = turnAfterAdvance;
  writeMatchSrsState(state);
  return state;
}

/** @deprecated — prefer recordMatchRoundResults */
export function recordMatchWordResult(cardId: string, success: boolean, now = Date.now()) {
  return recordMatchRoundResults([{ cardId, success }], now).byId[(cardId || "").trim()] || null;
}

/** @deprecated — turn advances inside recordMatchRoundResults */
export function advanceMatchRoundTurn() {
  const state = readMatchSrsState();
  state.turn += 1;
  writeMatchSrsState(state);
  return state.turn;
}

export function describeSoonestMatchWait(
  now = Date.now(),
): { kind: "turns"; n: number } | { kind: "time"; ms: number } | null {
  const state = readMatchSrsState();
  let bestTurns: number | null = null;
  let bestTime: number | null = null;
  for (const row of Object.values(state.byId)) {
    if (row.lastOutcome === "miss" && row.revisitTurns?.length) {
      const next = Math.min(...row.revisitTurns.filter((t) => t > state.turn));
      if (Number.isFinite(next)) {
        const turnsLeft = next - state.turn;
        if (turnsLeft > 0 && (bestTurns === null || turnsLeft < bestTurns)) bestTurns = turnsLeft;
      }
      continue;
    }
    const turnsLeft = row.nextTurn - state.turn;
    if (turnsLeft > 0 && (bestTurns === null || turnsLeft < bestTurns)) bestTurns = turnsLeft;
    const timeLeft = row.dueAt - now;
    if (timeLeft > 0 && (bestTime === null || timeLeft < bestTime)) bestTime = timeLeft;
  }
  if (bestTurns != null && bestTurns > 0) return { kind: "turns", n: bestTurns };
  if (bestTime != null && bestTime > 0) return { kind: "time", ms: bestTime };
  return null;
}
