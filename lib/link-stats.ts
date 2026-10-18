import { bumpGamesActivity } from "@/lib/games-activity";

/** Local ORDER evaluation — accuracy & sentence quality (not an arcade scoreboard). */

export type LinkSentenceOutcome = "clean" | "assisted" | "revealed";

export type LinkRoundResult = {
  /** 0–100 quality score from sentence outcomes. */
  score: number;
  /** Kept for older UI; maps from mastery tier. */
  stars: number;
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
  clean: number;
  assisted: number;
  revealed: number;
  accuracyPct: number;
  mastery: "strong" | "solid" | "building";
  at: number;
};

export type LinkStats = {
  bestScore: number;
  bestStars: number;
  bestAccuracyPct: number;
  roundsPlayed: number;
  totalSolved: number;
  totalClean: number;
  last: LinkRoundResult | null;
};

const KEY = "cyllene-link-stats-v2";
const LEGACY_KEY = "cyllene-link-stats-v1";

const empty: LinkStats = {
  bestScore: 0,
  bestStars: 0,
  bestAccuracyPct: 0,
  roundsPlayed: 0,
  totalSolved: 0,
  totalClean: 0,
  last: null,
};

/**
 * Language-practice scoring per sentence:
 * - clean (no wrong, no hint, ordered correctly): 100
 * - assisted (solved after wrongs and/or hint): 55–80
 * - revealed (show answer / failed): 10
 * Round score = average of sentence points.
 */
export function scoreLinkRound(input: {
  outcomes: LinkSentenceOutcome[];
  wrongsPerSentence?: number[];
  hintsPerSentence?: number[];
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
}): {
  score: number;
  stars: number;
  clean: number;
  assisted: number;
  revealed: number;
  accuracyPct: number;
  mastery: LinkRoundResult["mastery"];
} {
  const total = Math.max(1, input.total);
  const outcomes =
    input.outcomes.length > 0
      ? input.outcomes
      : Array.from({ length: total }, (_, i) =>
          i < input.solved ? ("assisted" as const) : ("revealed" as const),
        );

  let clean = 0;
  let assisted = 0;
  let revealed = 0;
  let points = 0;

  outcomes.forEach((outcome, i) => {
    if (outcome === "clean") {
      clean += 1;
      points += 100;
      return;
    }
    if (outcome === "assisted") {
      assisted += 1;
      const wrongs = Math.max(0, input.wrongsPerSentence?.[i] ?? 1);
      const hints = Math.max(0, input.hintsPerSentence?.[i] ?? 0);
      points += Math.max(55, 80 - wrongs * 10 - hints * 15);
      return;
    }
    revealed += 1;
    points += 10;
  });

  const score = Math.round(points / Math.max(1, outcomes.length));
  const solved = clean + assisted;
  const accuracyPct = Math.round((solved / total) * 100);
  const cleanPct = clean / total;

  let mastery: LinkRoundResult["mastery"] = "building";
  if (cleanPct >= 0.67 && accuracyPct >= 83) mastery = "strong";
  else if (accuracyPct >= 67 && revealed <= Math.ceil(total / 3)) mastery = "solid";

  const stars = mastery === "strong" ? 3 : mastery === "solid" ? 2 : solved > 0 ? 1 : 0;
  return { score, stars, clean, assisted, revealed, accuracyPct, mastery };
}

export function readLinkStats(): LinkStats {
  if (typeof window === "undefined") return { ...empty };
  try {
    const raw = window.localStorage.getItem(KEY) || window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return { ...empty };
    const parsed = JSON.parse(raw) as Partial<LinkStats> & { last?: Partial<LinkRoundResult> };
    return {
      bestScore: Number(parsed.bestScore) || 0,
      bestStars: Number(parsed.bestStars) || 0,
      bestAccuracyPct: Number(parsed.bestAccuracyPct) || 0,
      roundsPlayed: Number(parsed.roundsPlayed) || 0,
      totalSolved: Number(parsed.totalSolved) || 0,
      totalClean: Number(parsed.totalClean) || 0,
      last:
        parsed.last && typeof parsed.last === "object"
          ? ({
              score: Number(parsed.last.score) || 0,
              stars: Number(parsed.last.stars) || 0,
              solved: Number(parsed.last.solved) || 0,
              total: Number(parsed.last.total) || 0,
              hintsUsed: Number(parsed.last.hintsUsed) || 0,
              durationMs: Number(parsed.last.durationMs) || 0,
              clean: Number(parsed.last.clean) || 0,
              assisted: Number(parsed.last.assisted) || 0,
              revealed: Number(parsed.last.revealed) || 0,
              accuracyPct: Number(parsed.last.accuracyPct) || 0,
              mastery:
                parsed.last.mastery === "strong" || parsed.last.mastery === "solid"
                  ? parsed.last.mastery
                  : "building",
              at: Number(parsed.last.at) || Date.now(),
            } satisfies LinkRoundResult)
          : null,
    };
  } catch {
    return { ...empty };
  }
}

export function recordLinkRound(input: {
  outcomes: LinkSentenceOutcome[];
  wrongsPerSentence?: number[];
  hintsPerSentence?: number[];
  solved: number;
  total: number;
  hintsUsed: number;
  durationMs: number;
}): LinkRoundResult {
  const graded = scoreLinkRound(input);
  const result: LinkRoundResult = {
    ...graded,
    solved: input.solved,
    total: input.total,
    hintsUsed: input.hintsUsed,
    durationMs: input.durationMs,
    at: Date.now(),
  };
  const prev = readLinkStats();
  const next: LinkStats = {
    bestScore: Math.max(prev.bestScore, result.score),
    bestStars: Math.max(prev.bestStars, result.stars),
    bestAccuracyPct: Math.max(prev.bestAccuracyPct, result.accuracyPct),
    roundsPlayed: prev.roundsPlayed + 1,
    totalSolved: prev.totalSolved + input.solved,
    totalClean: prev.totalClean + result.clean,
    last: result,
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  bumpGamesActivity("link", result.at);
  return result;
}

export function formatLinkDuration(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
