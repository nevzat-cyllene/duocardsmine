/** Local LINK scoreboard — personal best only (no DB / leaderboard). */

export type LinkRoundResult = {
  score: number;
  stars: number;
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
  at: number;
};

export type LinkStats = {
  bestScore: number;
  bestStars: number;
  roundsPlayed: number;
  totalSolved: number;
  last: LinkRoundResult | null;
};

const KEY = "cyllene-link-stats-v1";

const empty: LinkStats = {
  bestScore: 0,
  bestStars: 0,
  roundsPlayed: 0,
  totalSolved: 0,
  last: null,
};

/** 100 base per sentence, −20 per hint, −1 per 5s after first 25s (floor 40% of max). */
export function scoreLinkRound(input: {
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
}): { score: number; stars: number } {
  const total = Math.max(1, input.total);
  const solved = Math.max(0, Math.min(input.solved, total));
  const maxScore = total * 100;
  const hintPenalty = Math.max(0, input.hintsUsed) * 20;
  const overMs = Math.max(0, input.durationMs - 25_000);
  const timePenalty = Math.floor(overMs / 5000);
  const raw = solved * 100 - hintPenalty - timePenalty;
  const floor = Math.floor(maxScore * 0.4);
  const score = Math.max(solved > 0 ? floor : 0, Math.min(maxScore, raw));
  const ratio = score / maxScore;
  const stars = ratio >= 0.92 ? 3 : ratio >= 0.72 ? 2 : ratio >= 0.45 ? 1 : 0;
  return { score, stars };
}

export function readLinkStats(): LinkStats {
  if (typeof window === "undefined") return { ...empty };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...empty };
    const parsed = JSON.parse(raw) as Partial<LinkStats>;
    return {
      bestScore: Number(parsed.bestScore) || 0,
      bestStars: Number(parsed.bestStars) || 0,
      roundsPlayed: Number(parsed.roundsPlayed) || 0,
      totalSolved: Number(parsed.totalSolved) || 0,
      last: parsed.last && typeof parsed.last === "object" ? (parsed.last as LinkRoundResult) : null,
    };
  } catch {
    return { ...empty };
  }
}

export function recordLinkRound(input: {
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
}): LinkRoundResult {
  const { score, stars } = scoreLinkRound(input);
  const result: LinkRoundResult = {
    score,
    stars,
    solved: input.solved,
    total: input.total,
    hintsUsed: input.hintsUsed,
    durationMs: input.durationMs,
    at: Date.now(),
  };
  const prev = readLinkStats();
  const next: LinkStats = {
    bestScore: Math.max(prev.bestScore, score),
    bestStars: Math.max(prev.bestStars, stars),
    roundsPlayed: prev.roundsPlayed + 1,
    totalSolved: prev.totalSolved + input.solved,
    last: result,
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return result;
}

export function formatLinkDuration(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
