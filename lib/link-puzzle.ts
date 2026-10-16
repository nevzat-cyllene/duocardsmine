import { readClientDict } from "@/lib/card-dictionary";
import { pickExpandingPracticeSet, softShuffle } from "@/lib/practice-priority";
import type { PracticeCard } from "@/lib/practice-types";

export const LINK_ROUND_SIZE = 6;
export const LINK_MIN_TOKENS = 3;
export const LINK_MAX_TOKENS = 8;
export const LINK_MAX_CHARS = 72;

export type LinkTile = {
  id: string;
  text: string;
  /** Index in the correct answer order. */
  order: number;
};

export type LinkPuzzle = {
  tokens: string[];
  tiles: LinkTile[];
  answerNorm: string;
  displaySentence: string;
  /** Turkish example sentence — never the single-word gloss. */
  clue: string;
};

export type LinkLangOpts = {
  nativeLanguage?: string | null;
  targetLanguage?: string | null;
};

const TOKEN_RE = /[^\s]+/gu;

export function normalizeLinkAnswer(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

/**
 * Proper sentence for the rail: First capital + trailing . ! ? …
 * (keeps existing terminal punctuation).
 */
export function formatLinkSentence(raw: string) {
  let text = raw.trim().replace(/\s+/g, " ");
  if (!text) return "";
  const first = text.charAt(0);
  text = first.toLocaleUpperCase("en-US") + text.slice(1);
  if (!/[.!?…]$/u.test(text)) text += ".";
  return text;
}

/** Split example into word tokens (punctuation stays attached to words). */
export function tokenizeLinkExample(example: string): string[] {
  const text = formatLinkSentence(example);
  if (!text) return [];
  return text.match(TOKEN_RE) || [];
}

export function isLinkEligibleExample(example: string) {
  const tokens = tokenizeLinkExample(example);
  if (tokens.length < LINK_MIN_TOKENS || tokens.length > LINK_MAX_TOKENS) return false;
  const joined = tokens.join(" ");
  if (joined.length > LINK_MAX_CHARS) return false;
  // Need at least two distinct tokens or shuffle is pointless.
  const unique = new Set(tokens.map((t) => t.toLocaleLowerCase()));
  return unique.size >= 2;
}

type ExamplePair = { english: string; turkish: string };

/**
 * Prefer dictionary enrich examples (up to 3) with Turkish lines;
 * fall back to the card's saved example + example_translation.
 * Never use the single-word gloss as the Turkish clue.
 */
export function collectLinkExamplePairs(
  card: PracticeCard,
  opts: LinkLangOpts = {},
): ExamplePair[] {
  const pairs: ExamplePair[] = [];
  const seen = new Set<string>();

  const push = (englishRaw: string, turkishRaw: string) => {
    const english = formatLinkSentence(englishRaw);
    const turkish = turkishRaw.trim().replace(/\s+/g, " ");
    if (!english || !turkish) return;
    if (!isLinkEligibleExample(english)) return;
    const key = normalizeLinkAnswer(english);
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({ english, turkish });
  };

  const native = (opts.nativeLanguage || "tr").toLowerCase();
  const study = (opts.targetLanguage || "en").toLowerCase();
  if (typeof window !== "undefined" && card.target) {
    const dict = readClientDict(card.target, native, study);
    for (const ex of dict?.examples || []) {
      push(String(ex.english || ""), String(ex.turkish || ""));
    }
  }

  push(card.example || "", card.example_translation || "");
  return pairs;
}

export function pickLinkExamplePair(
  card: PracticeCard,
  opts: LinkLangOpts = {},
  excludeSentenceNorms?: Set<string>,
): ExamplePair | null {
  const pairs = collectLinkExamplePairs(card, opts).filter(
    (pair) => !excludeSentenceNorms?.has(normalizeLinkAnswer(pair.english)),
  );
  if (!pairs.length) return null;
  return pairs[Math.floor(Math.random() * pairs.length)] || null;
}

export function isLinkEligibleCard(card: PracticeCard, opts: LinkLangOpts = {}) {
  return Boolean(pickLinkExamplePair(card, opts));
}

function puzzleFromPair(pair: ExamplePair): LinkPuzzle {
  const displaySentence = pair.english;
  const tokens = tokenizeLinkExample(displaySentence);
  const answerNorm = normalizeLinkAnswer(tokens.join(" "));
  const ordered: LinkTile[] = tokens.map((text, order) => ({
    id: `lk-${order}-${text}`,
    text,
    order,
  }));

  let tiles = softShuffle(ordered);
  let guard = 0;
  while (
    guard < 8 &&
    tiles.length > 1 &&
    tiles.every((tile, i) => tile.order === i)
  ) {
    tiles = softShuffle(ordered);
    guard += 1;
  }

  return {
    tokens,
    tiles,
    answerNorm,
    displaySentence,
    clue: pair.turkish.trim(),
  };
}

/**
 * Build scrambled word tiles for one dictionary-style example sentence.
 * Clue = Turkish example (not the headword gloss).
 * Pass excludeSentenceNorms so a round never repeats the same sentence.
 */
export function buildLinkPuzzle(
  card: PracticeCard,
  opts: LinkLangOpts = {},
  excludeSentenceNorms?: Set<string>,
): LinkPuzzle | null {
  const pair = pickLinkExamplePair(card, opts, excludeSentenceNorms);
  if (!pair) {
    if (excludeSentenceNorms?.size) return null;
    const fallback = formatLinkSentence(card.example || "");
    if (!fallback || !isLinkEligibleExample(fallback)) return null;
    return puzzleFromPair({ english: fallback, turkish: (card.example_translation || "").trim() });
  }
  return puzzleFromPair(pair);
}

/** All eligible puzzles for a card (one per unique example sentence). */
export function listLinkPuzzleCandidates(card: PracticeCard, opts: LinkLangOpts = {}): LinkPuzzle[] {
  const pairs = collectLinkExamplePairs(card, opts);
  if (pairs.length) return pairs.map((pair) => puzzleFromPair(pair));
  const fallback = buildLinkPuzzle(card, opts);
  return fallback ? [fallback] : [];
}

export type LinkRoundCandidate = {
  card: PracticeCard;
  puzzle: LinkPuzzle;
  sentenceNorm: string;
};

/**
 * Build an ORDER round that prefers unseen sentences this session.
 * Only recycles oldest-seen sentences after the fresh pool is exhausted.
 */
export function pickOrderRoundCandidates(
  cards: PracticeCard[],
  count: number,
  opts: LinkLangOpts,
  seenSentenceNorms: string[] = [],
): LinkRoundCandidate[] {
  const eligible = cards.filter((card) => isLinkEligibleCard(card, opts));
  if (!eligible.length || count <= 0) return [];

  const seenOrder = new Map<string, number>();
  seenSentenceNorms.forEach((norm, i) => {
    if (!seenOrder.has(norm)) seenOrder.set(norm, i);
  });

  const rankedCards = pickExpandingPracticeSet(eligible, eligible.length, {
    excludeIds: [],
    requireTranslation: false,
  });

  const fresh: LinkRoundCandidate[] = [];
  const recycled: LinkRoundCandidate[] = [];
  const usedNorms = new Set<string>();

  for (const card of rankedCards) {
    for (const puzzle of listLinkPuzzleCandidates(card, opts)) {
      const sentenceNorm = normalizeLinkAnswer(puzzle.displaySentence);
      if (!sentenceNorm || usedNorms.has(sentenceNorm)) continue;
      usedNorms.add(sentenceNorm);
      const item = { card, puzzle, sentenceNorm };
      if (seenOrder.has(sentenceNorm)) recycled.push(item);
      else fresh.push(item);
    }
  }

  const softFresh = softShuffle(fresh);
  // Prefer unused cards’ fresh sentences first (already roughly ordered by card rank).
  const picked: LinkRoundCandidate[] = [];
  const pickedNorms = new Set<string>();
  const pickedCardFresh = new Set<string>();

  for (const item of softFresh) {
    if (picked.length >= count) break;
    // Light diversity: avoid stacking many sentences from the same card early.
    if (pickedCardFresh.has(item.card.id) && softFresh.length - picked.length > count) continue;
    picked.push(item);
    pickedNorms.add(item.sentenceNorm);
    pickedCardFresh.add(item.card.id);
  }
  for (const item of softFresh) {
    if (picked.length >= count) break;
    if (pickedNorms.has(item.sentenceNorm)) continue;
    picked.push(item);
    pickedNorms.add(item.sentenceNorm);
  }

  if (picked.length < count) {
    recycled.sort(
      (a, b) => (seenOrder.get(a.sentenceNorm) ?? 0) - (seenOrder.get(b.sentenceNorm) ?? 0),
    );
    for (const item of recycled) {
      if (picked.length >= count) break;
      if (pickedNorms.has(item.sentenceNorm)) continue;
      picked.push(item);
      pickedNorms.add(item.sentenceNorm);
    }
  }

  // Tiny shuffle so the round isn’t a fixed urgency ladder.
  return softShuffle(picked.slice(0, count));
}

export function composeLinkAnswer(placements: (LinkTile | null)[]) {
  return placements
    .filter(Boolean)
    .map((tile) => tile!.text)
    .join(" ");
}

export function isLinkComplete(placements: (LinkTile | null)[], tokenCount: number) {
  if (placements.length !== tokenCount) return false;
  return placements.every(Boolean);
}

export function isLinkCorrect(placements: (LinkTile | null)[], answerNorm: string) {
  return normalizeLinkAnswer(composeLinkAnswer(placements)) === answerNorm;
}

/** First empty rail slot, or -1. */
export function nextLinkSlotIndex(placements: (LinkTile | null)[], from = 0) {
  for (let i = from; i < placements.length; i += 1) {
    if (!placements[i]) return i;
  }
  for (let i = 0; i < from; i += 1) {
    if (!placements[i]) return i;
  }
  return -1;
}

/** Fill every rail slot with the correct tiles (Show answer) — no speech / no round skip. */
export function applyLinkFullAnswer(
  tokens: string[],
  placements: (LinkTile | null)[],
  bank: LinkTile[],
): { placements: LinkTile[]; bank: LinkTile[] } {
  const pool = [...(placements.filter(Boolean) as LinkTile[]), ...bank];
  const remaining = [...pool];
  const filled = tokens.map((want, slot) => {
    const wantNorm = want.toLocaleLowerCase();
    let idx = remaining.findIndex((tile) => tile.order === slot);
    if (idx < 0) {
      idx = remaining.findIndex((tile) => tile.text.toLocaleLowerCase() === wantNorm);
    }
    if (idx < 0) {
      return { id: `answer-${slot}`, text: want, order: slot };
    }
    const [tile] = remaining.splice(idx, 1);
    return tile;
  });
  return { placements: filled, bank: [] };
}

/**
 * Hint: place the correct next token into the first empty slot.
 * Returns updated placements/bank and whether a hint was applied.
 */
export function applyLinkHint(
  tokens: string[],
  placements: (LinkTile | null)[],
  bank: LinkTile[],
): { placements: (LinkTile | null)[]; bank: LinkTile[]; applied: boolean } {
  const slot = nextLinkSlotIndex(placements);
  if (slot < 0) return { placements, bank, applied: false };
  const want = tokens[slot];
  const wantNorm = want.toLocaleLowerCase();
  let tileIdx = bank.findIndex((t) => t.order === slot);
  if (tileIdx < 0) {
    tileIdx = bank.findIndex((t) => t.text.toLocaleLowerCase() === wantNorm);
  }
  if (tileIdx < 0) return { placements, bank, applied: false };
  const tile = bank[tileIdx];
  const nextPlacements = [...placements];
  nextPlacements[slot] = tile;
  return {
    placements: nextPlacements,
    bank: bank.filter((_, i) => i !== tileIdx),
    applied: true,
  };
}
