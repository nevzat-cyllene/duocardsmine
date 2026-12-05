import { readCardContent } from "@/lib/card-content";
import { readClientDict } from "@/lib/card-dictionary";
import {
  isLinkMissDue,
  isLinkSentenceEligible,
  isLinkSentenceTurnReady,
  type LinkSrsState,
} from "@/lib/link-seen";
import { metricBucket } from "@/lib/progress-display";
import { softShuffle } from "@/lib/practice-priority";
import type { PracticeCard } from "@/lib/practice-types";

function cardRecencyTs(card: PracticeCard) {
  const created = card.created_at ? Date.parse(card.created_at) : 0;
  const updated = card.updated_at ? Date.parse(card.updated_at) : 0;
  const a = Number.isFinite(created) ? created : 0;
  const b = Number.isFinite(updated) ? updated : 0;
  return Math.max(a, b);
}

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

/** Reject English dictionary definitions posing as example sentences. */
export function isUsableLinkEnglish(text: string) {
  const value = text.trim().replace(/\s+/g, " ");
  if (!value) return false;
  // "to disregard danger or not care at all" / "To disregard … or …"
  if (/^to\s+/i.test(value) && /\bor\b/i.test(value)) return false;
  // "to X, to Y" gloss lists
  if (/^to\s+/i.test(value) && value.split(",").length >= 2) return false;
  return true;
}

export function isLinkEligibleExample(example: string, expanded = false) {
  if (!isUsableLinkEnglish(example)) return false;
  const tokens = tokenizeLinkExample(example);
  if (tokens.length < LINK_MIN_TOKENS || tokens.length > (expanded ? 16 : LINK_MAX_TOKENS)) return false;
  const joined = tokens.join(" ");
  if (joined.length > (expanded ? 180 : LINK_MAX_CHARS)) return false;
  // Need at least two distinct tokens or shuffle is pointless.
  const unique = new Set(tokens.map((t) => t.toLocaleLowerCase()));
  return unique.size >= 2;
}

type ExamplePair = { english: string; turkish: string };

/**
 * Reject dictionary gloss lists / definition mush.
 * Keep real sentence translations (commas + terminal punctuation OK).
 * Junk examples: "toplantiyi uzatmak, …", "Tehlikeyi önemsememek veya hiç önemsememek."
 */
export function isUsableLinkClue(text: string) {
  const value = text.trim().replace(/\s+/g, " ");
  if (value.length < 2) return false;
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  const hasTerminal = /[.!?…]$/u.test(value);
  // Gloss lists: 3+ short senses, no sentence ending.
  if (
    parts.length >= 3
    && parts.every((part) => part.split(/\s+/).length <= 4)
    && !hasTerminal
  ) {
    return false;
  }
  // Two ultra-short senses: "fare, sıçan"
  if (
    parts.length === 2
    && parts.every((part) => part.split(/\s+/).length <= 2)
    && words.length <= 4
    && !hasTerminal
  ) {
    return false;
  }
  // Definition style: "…mek veya …mek" / "…mak veya …mak" (MyMemory gloss mush).
  if (/\bveya\b/i.test(value) && /(mek|mak|memek|mamak)\b/i.test(value)) {
    const infHits = value.match(/\b[\p{L}]+(?:mek|mak|memek|mamak)\b/giu) || [];
    if (infHits.length >= 1 && (infHits.length >= 2 || !hasTerminal || words.length <= 8)) {
      return false;
    }
  }
  // Bare infinitive chains without real sentence shape.
  const infOnly = value.match(/\b[\p{L}]+(?:mek|mak|memek|mamak)\b/giu) || [];
  if (infOnly.length >= 2 && !hasTerminal && words.length <= 10) {
    return false;
  }
  return true;
}

/**
 * ORDER uses example SENTENCES only (not the headword gloss).
 * - English line = scramble target (required)
 * - Native line = translation of that same example (never card.translation gloss)
 */
export function collectLinkExamplePairs(
  card: PracticeCard,
  opts: LinkLangOpts = {},
): ExamplePair[] {
  const pairs: ExamplePair[] = [];
  const seen = new Set<string>();

  const push = (englishRaw: string, turkishRaw: string) => {
    const english = formatLinkSentence(englishRaw);
    if (!english || !isLinkEligibleExample(english, (opts.targetLanguage || "en") === "en")) return;
    const rawTr = turkishRaw.trim().replace(/\s+/g, " ");
    // Never fall back to card.translation — that injects gloss lists into the clue.
    const turkish = isUsableLinkClue(rawTr) ? rawTr : "";
    const key = normalizeLinkAnswer(english);
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({ english, turkish });
  };

  const native = (opts.nativeLanguage || "tr").toLowerCase();
  const study = (opts.targetLanguage || "en").toLowerCase();
  const stored = study === "en" ? readCardContent(card.notes, card.target) : null;
  if (study === "en" && card.target.trim().split(/\s+/).length >= 3) {
    push(card.target, card.translation || "");
  }
  push(card.example || "", card.example_translation || "");
  if (stored?.nativeLanguage === native) {
    for (const ex of [...stored.examples].sort((a, b) => tokenizeLinkExample(a.english).length - tokenizeLinkExample(b.english).length)) push(ex.english, ex.turkish);
  }
  if (!stored && typeof window !== "undefined" && card.target) {
    const dict = readClientDict(card.target, native, study);
    for (const ex of dict?.examples || []) {
      push(String(ex.english || ""), String(ex.turkish || ""));
    }
  }

  push(card.example || "", card.example_translation || "");
  // Prefer bilingual sentence pairs first for pickers.
  pairs.sort((a, b) => Number(Boolean(b.turkish)) - Number(Boolean(a.turkish)));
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
  // Prefer pairs that already have a native sentence translation.
  const withClue = pairs.filter((pair) => pair.turkish);
  return withClue[0] || pairs[0] || null;
}

export function isLinkEligibleCard(card: PracticeCard, opts: LinkLangOpts = {}) {
  // Playable English example sentence is enough; missing clue is filled via translate.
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

  // Top hint = native translation of THIS example sentence (never headword gloss).
  const clue = isUsableLinkClue(pair.turkish) ? pair.turkish.trim() : "";

  return {
    tokens,
    tiles,
    answerNorm,
    displaySentence,
    clue,
  };
}

/**
 * Build scrambled word tiles for one example sentence.
 * Clue = native translation of that same example sentence.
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
    return puzzleFromPair({
      english: fallback,
      turkish: (card.example_translation || "").trim(),
    });
  }
  return puzzleFromPair(pair);
}

/** One stable sentence per card; completing it never unlocks extra examples. */
export function listLinkPuzzleCandidates(card: PracticeCard, opts: LinkLangOpts = {}): LinkPuzzle[] {
  const pairs = collectLinkExamplePairs(card, opts);
  if (pairs.length) return [puzzleFromPair(pairs[0])];
  const fallback = buildLinkPuzzle(card, opts);
  return fallback ? [fallback] : [];
}

export type LinkRoundCandidate = {
  card: PracticeCard;
  puzzle: LinkPuzzle;
  sentenceNorm: string;
  availability: "scheduled" | "extra" | "skipped";
};

/**
 * Prefer scheduled practice from Practiced, then the rest of the deck.
 * Keep cooling sentences available for extra practice when the queue runs out.
 */
export function pickOrderRoundCandidates(
  cards: PracticeCard[],
  count: number,
  opts: LinkLangOpts,
  srs: LinkSrsState = { turn: 0, byNorm: {}, recentNorms: [] },
  now = Date.now(),
): LinkRoundCandidate[] {
  if (count <= 0) return [];

  const rankedCards = [...cards].sort((a, b) => {
    const aClue = Number(Boolean((a.example_translation || "").trim()));
    const bClue = Number(Boolean((b.example_translation || "").trim()));
    const recency = cardRecencyTs(b) - cardRecencyTs(a);
    if (recency !== 0) return recency;
    if (bClue !== aClue) return bClue - aClue;
    return (a.target || "").localeCompare(b.target || "");
  });

  type Ranked = LinkRoundCandidate & {
    priority: number;
    order: number;
  };
  const ranked: Ranked[] = [];
  for (const card of rankedCards) {
    const [puzzle] = listLinkPuzzleCandidates(card, opts);
    if (!puzzle) continue;
    const sentenceNorm = puzzle.answerNorm;
    const progress = srs.byNorm[sentenceNorm];
    const snoozedUntil = progress?.snoozedUntil ?? 0;
    const availability = isLinkSentenceEligible(progress, srs.turn, now)
      ? "scheduled"
      : snoozedUntil > now ? "skipped" : "extra";
    let priority: number;
    let order = 0;
    if (availability === "skipped") {
      priority = 9;
      order = snoozedUntil;
    } else if (availability === "extra") {
      priority = 8;
      order = progress?.lastAt ?? 0;
    } else {
      const bucket = metricBucket(card, now) === "practiced" ? 0 : 4;
      if (isLinkMissDue(progress, srs.turn)) {
        priority = bucket;
        order = progress.nextTurn;
      } else if (!progress) {
        priority = bucket + 1;
      } else {
        priority = bucket + (isLinkSentenceTurnReady(progress, srs.turn) ? 2 : 3);
      }
    }
    ranked.push({ card, puzzle, sentenceNorm, availability, priority, order });
  }

  ranked.sort((a, b) => a.priority - b.priority || a.order - b.order);
  const picked: LinkRoundCandidate[] = [];
  const usedNorms = new Set<string>();
  const usedCards = new Set<string>();
  for (const { card, puzzle, sentenceNorm, availability } of ranked) {
    if (usedCards.has(card.id) || usedNorms.has(sentenceNorm)) continue;
    picked.push({ card, puzzle, sentenceNorm, availability });
    usedCards.add(card.id);
    usedNorms.add(sentenceNorm);
    if (picked.length >= count) break;
  }
  return picked;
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
 * Insert a tile at `slotIndex`, shifting the rest one step right into the next hole
 * (or off the end → overflow). If moving within the rail, pass `fromSlot` so the
 * vacated seat becomes the hole that absorbs the shift.
 */
export function insertLinkTileAt(
  placements: (LinkTile | null)[],
  tile: LinkTile,
  slotIndex: number,
  fromSlot: number | null = null,
): { placements: (LinkTile | null)[]; overflow: LinkTile | null } {
  if (slotIndex < 0 || slotIndex >= placements.length) {
    return { placements, overflow: null };
  }
  if (fromSlot != null && fromSlot === slotIndex) {
    return { placements, overflow: null };
  }

  const next = [...placements];
  if (fromSlot != null && fromSlot >= 0 && fromSlot < next.length) {
    next[fromSlot] = null;
  }

  let carry: LinkTile | null = tile;
  for (let i = slotIndex; i < next.length; i += 1) {
    const prev = next[i];
    next[i] = carry;
    carry = prev;
    if (carry == null) {
      return { placements: next, overflow: null };
    }
  }
  return { placements: next, overflow: carry };
}

/** Fill every rail slot with the correct tiles (Show answer) — no speech / no round skip. */
export function applyLinkFullAnswer(
  tokens: string[],
  placements: (LinkTile | null)[],
  bank: (LinkTile | null)[],
): { placements: LinkTile[]; bank: (LinkTile | null)[] } {
  const pool = [
    ...(placements.filter(Boolean) as LinkTile[]),
    ...(bank.filter(Boolean) as LinkTile[]),
  ];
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
  // Keep bank length so layout slots stay reserved (all empty).
  return { placements: filled, bank: bank.map(() => null) };
}

/**
 * Hint: place the correct next token into the first empty slot.
 * Returns updated placements/bank and whether a hint was applied.
 * Bank holes stay as null — remaining chips do not reflow.
 */
export function applyLinkHint(
  tokens: string[],
  placements: (LinkTile | null)[],
  bank: (LinkTile | null)[],
): { placements: (LinkTile | null)[]; bank: (LinkTile | null)[]; applied: boolean } {
  const slot = nextLinkSlotIndex(placements);
  if (slot < 0) return { placements, bank, applied: false };
  const want = tokens[slot];
  const wantNorm = want.toLocaleLowerCase();
  let tileIdx = bank.findIndex((t) => t?.order === slot);
  if (tileIdx < 0) {
    tileIdx = bank.findIndex((t) => t?.text.toLocaleLowerCase() === wantNorm);
  }
  if (tileIdx < 0) return { placements, bank, applied: false };
  const tile = bank[tileIdx];
  if (!tile) return { placements, bank, applied: false };
  const nextPlacements = [...placements];
  nextPlacements[slot] = tile;
  return {
    placements: nextPlacements,
    bank: bank.map((t, i) => (i === tileIdx ? null : t)),
    applied: true,
  };
}
