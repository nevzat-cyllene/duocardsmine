/** Normalize speech/text for fuzzy pronunciation matching. */
export function normalizeSpeech(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

/** 0–100 similarity from edit distance. */
export function textSimilarity(expected: string, heard: string) {
  const a = normalizeSpeech(expected);
  const b = normalizeSpeech(heard);
  if (!a || !b) return 0;
  if (a === b) return 100;
  // Prefer best match against any token / full phrase.
  const candidates = [b, ...b.split(" ").filter(Boolean)];
  let best = 0;
  for (const piece of candidates) {
    const dist = levenshtein(a, piece);
    const score = Math.round((1 - dist / Math.max(a.length, piece.length)) * 100);
    if (score > best) best = score;
  }
  // Also compare full strings when expected is multi-word.
  if (a.includes(" ")) {
    const dist = levenshtein(a, b);
    const score = Math.round((1 - dist / Math.max(a.length, b.length)) * 100);
    if (score > best) best = score;
  }
  return Math.max(0, Math.min(100, best));
}

/**
 * Combine transcript similarity with Web Speech confidence (when present).
 * Confidence alone is unreliable; similarity is the primary signal.
 */
export function pronunciationScore(expected: string, heard: string, confidence?: number) {
  const sim = textSimilarity(expected, heard);
  const conf =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Math.round(Math.max(0, Math.min(1, confidence)) * 100)
      : null;
  if (conf == null) return sim;
  // Weight similarity higher — confidence is often noisy on short words.
  return Math.round(sim * 0.78 + conf * 0.22);
}

export function isPronunciationPass(score: number) {
  return score >= 70;
}

const TRIES_KEY = "cyllene-pron-tries-v1";
const DAILY_FREE_TRIES = 8;

type TriesState = { day: string; remaining: number };

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function readPronunciationTries(): number {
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

export function consumePronunciationTry(): number {
  const remaining = Math.max(0, readPronunciationTries() - 1);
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
