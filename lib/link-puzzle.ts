import { softShuffle } from "@/lib/practice-priority";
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
  clue: string;
};

const TOKEN_RE = /[^\s]+/gu;

export function normalizeLinkAnswer(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

/** Split example into word tokens (punctuation stays attached to words). */
export function tokenizeLinkExample(example: string): string[] {
  const text = example.trim().replace(/\s+/g, " ");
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

export function isLinkEligibleCard(card: PracticeCard) {
  const example = (card.example || "").trim();
  if (!isLinkEligibleExample(example)) return false;
  const clue = (card.example_translation || card.translation || "").trim();
  return Boolean(clue);
}

export function linkClueForCard(card: PracticeCard) {
  return (card.example_translation || card.translation || "").trim();
}

/**
 * Build scrambled word tiles for one example sentence.
 * Ensures shuffle differs from the correct order when possible.
 */
export function buildLinkPuzzle(card: PracticeCard): LinkPuzzle {
  const displaySentence = (card.example || "").trim().replace(/\s+/g, " ");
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
    clue: linkClueForCard(card),
  };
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
