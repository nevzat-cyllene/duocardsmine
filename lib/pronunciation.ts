/**
 * Pronunciation check via Web Speech ASR.
 *
 * Honest model: the browser hears a transcript. We score how closely that
 * transcript matches the target word — we do NOT invent a "pronunciation %"
 * from confidence alone. Confidence only lightly adjusts an already-correct match.
 */

export function normalizeSpeech(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘ʻʹ]/g, "'")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Common ASR / spelling variants that should count as the same word. */
const VARIANT_GROUPS = [
  ["color", "colour"],
  ["favor", "favour"],
  ["behavior", "behaviour"],
  ["center", "centre"],
  ["meter", "metre"],
  ["theater", "theatre"],
  ["organize", "organise"],
  ["recognize", "recognise"],
  ["traveling", "travelling"],
  ["canceled", "cancelled"],
  ["gray", "grey"],
  ["defense", "defence"],
  ["offense", "offence"],
  ["ok", "okay"],
  ["gonna", "going to"],
  ["wanna", "want to"],
];

function canonicalForm(value: string) {
  const n = normalizeSpeech(value);
  for (const group of VARIANT_GROUPS) {
    if (group.some((g) => normalizeSpeech(g) === n)) return group[0];
  }
  return n;
}

function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function tokens(value: string) {
  return normalizeSpeech(value).split(" ").filter(Boolean);
}

function clampScore(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Pure transcript↔target similarity (0–100).
 * Prefers exact / canonical match; never scores a wrong word highly.
 */
export function textSimilarity(expected: string, heard: string) {
  const want = canonicalForm(expected);
  const got = canonicalForm(heard);
  if (!want || !got) return 0;
  if (want === got) return 100;

  const wantTokens = tokens(want);
  const gotTokens = tokens(got);

  // Heard phrase contains the exact target as a whole word (e.g. "the apple" vs "apple").
  if (wantTokens.length === 1 && gotTokens.includes(wantTokens[0])) return 96;

  // Multi-word: require all expected tokens present in order (loose).
  if (wantTokens.length > 1) {
    let gi = 0;
    let matched = 0;
    for (const wt of wantTokens) {
      while (gi < gotTokens.length && gotTokens[gi] !== wt) gi += 1;
      if (gi < gotTokens.length && gotTokens[gi] === wt) {
        matched += 1;
        gi += 1;
      }
    }
    if (matched === wantTokens.length) return 94;
    const ratio = matched / wantTokens.length;
    if (ratio >= 0.75) return clampScore(70 + ratio * 20);
    return clampScore(ratio * 55);
  }

  // Single-word near-miss via edit distance — strict for short words.
  const dist = levenshtein(want, got);
  const maxLen = Math.max(want.length, got.length);
  if (want.length <= 3) {
    // Short words: only exact (already handled) or very close (1 edit on 3-letter).
    if (dist === 1 && want.length === 3) return 62;
    return clampScore((1 - dist / maxLen) * 40);
  }
  if (want.length <= 5) {
    if (dist === 1) return 78;
    if (dist === 2) return 55;
    return clampScore((1 - dist / maxLen) * 50);
  }
  // Longer words: 1 edit is close, 2 is weak.
  if (dist === 1) return 86;
  if (dist === 2) return 68;
  if (dist === 3) return 48;
  return clampScore((1 - dist / maxLen) * 100);
}

/**
 * Final pronunciation score.
 * - Exact / near-exact transcript match → high score (confidence only fine-tunes)
 * - Wrong transcript → low score; confidence cannot rescue it
 */
export function pronunciationScore(
  expected: string,
  heard: string,
  confidence?: number,
) {
  const sim = textSimilarity(expected, heard);
  const conf =
    typeof confidence === "number" && Number.isFinite(confidence) && confidence > 0
      ? Math.max(0, Math.min(1, confidence))
      : null;

  // Exact / near-exact: trust the match; confidence only nudges within a band.
  if (sim >= 94) {
    if (conf == null) return sim === 100 ? 98 : sim;
    // conf 0.5→92, conf 1→100 for exact-ish
    return clampScore(88 + conf * 12);
  }
  if (sim >= 85) {
    if (conf == null) return sim;
    return clampScore(sim * 0.92 + conf * 100 * 0.08);
  }

  // Borderline / wrong: similarity alone — never inflate with confidence.
  return sim;
}

/** Pass only when ASR clearly heard the target (or a trivial near-miss on long words). */
export function isPronunciationPass(score: number) {
  return score >= 85;
}

/** Pick best alternative among ASR hypotheses. */
export function bestPronunciationMatch(
  expected: string,
  alternatives: Array<{ transcript: string; confidence?: number }>,
) {
  let best = { score: 0, heard: "", confidence: 0 };
  for (const alt of alternatives) {
    const heard = (alt.transcript || "").trim();
    if (!heard) continue;
    const conf =
      typeof alt.confidence === "number" && Number.isFinite(alt.confidence)
        ? alt.confidence
        : undefined;
    const score = pronunciationScore(expected, heard, conf);
    if (score > best.score) {
      best = { score, heard, confidence: conf ?? 0 };
    }
  }
  return best;
}

// ——— Daily try limits ———

const TRIES_KEY = "cyllene-pron-tries-v2";
export const DAILY_FREE_TRIES = 10;
/** Sentinel for unlimited (premium). */
export const UNLIMITED_TRIES = -1;

type TriesState = { day: string; remaining: number };

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function readPronunciationTries(plan: "FREE" | "PREMIUM" = "FREE"): number {
  if (plan === "PREMIUM") return UNLIMITED_TRIES;
  if (typeof window === "undefined") return DAILY_FREE_TRIES;
  try {
    const raw = localStorage.getItem(TRIES_KEY);
    if (!raw) return DAILY_FREE_TRIES;
    const parsed = JSON.parse(raw) as TriesState;
    if (parsed.day !== todayKey()) return DAILY_FREE_TRIES;
    return Math.max(0, Number(parsed.remaining) || 0);
  } catch {
    return DAILY_FREE_TRIES;
  }
}

export function consumePronunciationTry(plan: "FREE" | "PREMIUM" = "FREE"): number {
  if (plan === "PREMIUM") return UNLIMITED_TRIES;
  const remaining = Math.max(0, readPronunciationTries("FREE") - 1);
  try {
    localStorage.setItem(
      TRIES_KEY,
      JSON.stringify({ day: todayKey(), remaining } satisfies TriesState),
    );
  } catch {
    /* ignore */
  }
  return remaining;
}

export function isUnlimitedTries(remaining: number) {
  return remaining < 0;
}
