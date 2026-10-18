import { readClientDict } from "@/lib/card-dictionary";
import {
  isLinkMissDue,
  isLinkSentenceEligible,
  isLinkSentenceTurnReady,
  type LinkSrsState,
  type LinkSentenceProgress,
} from "@/lib/link-seen";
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

export function isLinkEligibleExample(example: string) {
  if (!isUsableLinkEnglish(example)) return false;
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
    if (!english || !isLinkEligibleExample(english)) return;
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
  if (typeof window !== "undefined" && card.target) {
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
 * Build an ORDER round:
 * 1) Miss-ladder sentences due now (jump the queue — next round includes them)
 * 2) Never-seen / fresh
 * 3) Correct items whose time floor elapsed
 * 4) Prefer puzzles that already have a native sentence clue
 */
export function pickOrderRoundCandidates(
  cards: PracticeCard[],
  count: number,
  opts: LinkLangOpts,
  srs: LinkSrsState = { turn: 0, byNorm: {}, recentNorms: [] },
  now = Date.now(),
): LinkRoundCandidate[] {
  const withExample = cards.filter((card) => Boolean((card.example || "").trim()));
  const eligibleCards = cards.filter((card) => isLinkEligibleCard(card, opts));
  if (!eligibleCards.length || count <= 0) return [];

  const rankedCards = [...eligibleCards].sort((a, b) => {
    const aClue = Number(Boolean((a.example_translation || "").trim()));
    const bClue = Number(Boolean((b.example_translation || "").trim()));
    if (bClue !== aClue) return bClue - aClue;
    const recency = cardRecencyTs(b) - cardRecencyTs(a);
    if (recency !== 0) return recency;
    return (a.target || "").localeCompare(b.target || "");
  });

  type Ranked = LinkRoundCandidate & {
    progress: LinkSentenceProgress | null;
    turnReady: boolean;
    missDue: boolean;
  };
  const missDuePool: Ranked[] = [];
  const fresh: Ranked[] = [];
  const dueTurnReady: Ranked[] = [];
  const dueTurnSoft: Ranked[] = [];
  const usedNorms = new Set<string>();
  const usedCards = new Set<string>();
  let skippedCooling = 0;

  for (const card of rankedCards) {
    const puzzles = [...listLinkPuzzleCandidates(card, opts)].sort(
      (a, b) => Number(Boolean(b.clue?.trim())) - Number(Boolean(a.clue?.trim())),
    );
    let chosen: Ranked | null = null;
    for (const puzzle of puzzles) {
      const sentenceNorm = normalizeLinkAnswer(puzzle.displaySentence);
      if (!sentenceNorm || usedNorms.has(sentenceNorm)) continue;
      const progress = srs.byNorm[sentenceNorm] || null;
      if (!isLinkSentenceEligible(progress, srs.turn, now)) {
        skippedCooling += 1;
        continue;
      }
      const turnReady = isLinkSentenceTurnReady(progress, srs.turn);
      const missDue = isLinkMissDue(progress, srs.turn);
      const item: Ranked = {
        card,
        puzzle,
        sentenceNorm,
        progress,
        turnReady,
        missDue,
      };
      if (!progress) {
        if (!chosen || (!chosen.puzzle.clue && puzzle.clue)) chosen = item;
        if (puzzle.clue) break;
        continue;
      }
      if (!chosen) chosen = item;
      else if (!chosen.missDue && missDue) chosen = item;
      else if (chosen.missDue === missDue && !chosen.turnReady && turnReady) chosen = item;
      else if (
        chosen.missDue === missDue &&
        chosen.turnReady === turnReady &&
        !chosen.puzzle.clue &&
        puzzle.clue
      ) {
        chosen = item;
      }
    }
    if (!chosen) continue;
    usedNorms.add(chosen.sentenceNorm);
    if (chosen.missDue) missDuePool.push(chosen);
    else if (!chosen.progress) fresh.push(chosen);
    else if (chosen.turnReady) dueTurnReady.push(chosen);
    else dueTurnSoft.push(chosen);
  }

  // Soonest miss revisit first so the next round of 6 absorbs recent wrongs.
  missDuePool.sort((a, b) => {
    const soonest = (row: Ranked) => {
      const revisits = row.progress?.revisitTurns?.filter((t) => t <= srs.turn) ?? [];
      if (revisits.length) return Math.min(...revisits);
      return row.progress?.nextTurn ?? 0;
    };
    return soonest(a) - soonest(b);
  });

  const picked: LinkRoundCandidate[] = [];
  const take = (pool: Ranked[]) => {
    for (const item of pool) {
      if (picked.length >= count) break;
      if (usedCards.has(item.card.id)) continue;
      picked.push({ card: item.card, puzzle: item.puzzle, sentenceNorm: item.sentenceNorm });
      usedCards.add(item.card.id);
    }
  };

  take(missDuePool);
  take(fresh);
  take(dueTurnReady);
  take(dueTurnSoft);

  const result = picked.slice(0, count);
  // #region agent log
  if (typeof window !== "undefined") {
    const blocked = Object.values(srs.byNorm).filter(
      (p) => !isLinkSentenceEligible(p, srs.turn, now),
    ).length;
    fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "8b1ce6" },
      body: JSON.stringify({
        sessionId: "8b1ce6",
        runId: "miss-ladder",
        hypothesisId: "T",
        location: "link-puzzle.ts:pickOrderRoundCandidates",
        message: "ORDER round pick",
        data: {
          srsTurn: srs.turn,
          srsNormCount: Object.keys(srs.byNorm).length,
          cardTotal: cards.length,
          withExample: withExample.length,
          eligibleCards: eligibleCards.length,
          blockedByTime: blocked,
          skippedCooling,
          missDue: missDuePool.length,
          fresh: fresh.length,
          dueTurnReady: dueTurnReady.length,
          dueTurnSoft: dueTurnSoft.length,
          picked: result.length,
          pickedMiss: result.filter((r) => isLinkMissDue(srs.byNorm[r.sentenceNorm], srs.turn))
            .length,
          pickedPreviews: result.map((r) => ({
            n: r.sentenceNorm.slice(0, 40),
            miss: isLinkMissDue(srs.byNorm[r.sentenceNorm], srs.turn),
            revisits: srs.byNorm[r.sentenceNorm]?.revisitTurns?.slice(0, 5) ?? [],
            nextTurn: srs.byNorm[r.sentenceNorm]?.nextTurn ?? null,
          })),
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  }
  // #endregion
  return result;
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
