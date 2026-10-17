import {
  isFillWordEligible,
  type FillSrsState,
  type FillWordProgress,
} from "@/lib/fill-seen";
import { pickExpandingPracticeSet, softShuffle } from "@/lib/practice-priority";
import type { PracticeCard } from "@/lib/practice-types";

/** Soft cap so slots stay readable on a phone. */
export const FILL_MAX_LETTERS = 18;
/** Single-word targets only (no phrases / multi-word groups). */
export const FILL_MAX_CHARS = 22;
export const FILL_ROUND_SIZE = 9;

export type FillSlot = {
  index: number;
  /** Actual character from the target (preserves case for display of revealed). */
  char: string;
  kind: "letter" | "space" | "punct";
  /** Pre-opened or opened via hint — not filled from tiles. */
  revealed: boolean;
};

export type FillTile = {
  id: string;
  char: string;
};

export type FillPuzzle = {
  slots: FillSlot[];
  tiles: FillTile[];
  /** Normalized answer for comparison. */
  answerNorm: string;
  letterCount: number;
};

const LETTER_RE = /\p{L}/u;

export function normalizeFillAnswer(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function charKind(ch: string): FillSlot["kind"] {
  if (ch === " " || ch === "\u00a0") return "space";
  if (LETTER_RE.test(ch)) return "letter";
  return "punct";
}

/** How many letters to pre-reveal (1–2 short, ~25% longer). */
export function revealBudget(letterCount: number) {
  if (letterCount <= 1) return 0;
  if (letterCount <= 4) return 1;
  if (letterCount <= 7) return Math.min(2, Math.max(1, Math.round(letterCount * 0.22)));
  return Math.min(4, Math.max(2, Math.round(letterCount * 0.25)));
}

export function isFillEligibleTarget(target: string) {
  const trimmed = target.trim();
  if (!trimmed) return false;
  // FILL is single-word only — reject phrases / multi-word groups.
  if (/\s/u.test(trimmed)) return false;
  if (trimmed.length > FILL_MAX_CHARS) return false;
  let letters = 0;
  for (const ch of trimmed) {
    if (LETTER_RE.test(ch)) letters += 1;
  }
  return letters >= 2 && letters <= FILL_MAX_LETTERS;
}

export function isFillEligibleCard(card: PracticeCard) {
  return isFillEligibleTarget(card.target || "") && Boolean((card.translation || "").trim());
}

/**
 * Pick a FILL round: recently studied first, but skip words still on turn/time cooldown.
 * Never fills from cooling words (same anti-replay rule as ORDER).
 */
export function pickFillRoundCandidates(
  cards: PracticeCard[],
  count: number,
  srs: FillSrsState,
  now = Date.now(),
): PracticeCard[] {
  const eligible = cards.filter((card) => {
    if (!isFillEligibleCard(card)) return false;
    const progress: FillWordProgress | undefined = srs.byId[card.id];
    return isFillWordEligible(progress, srs.turn, now);
  });
  if (!eligible.length || count <= 0) return [];
  return pickExpandingPracticeSet(eligible, count, {
    excludeIds: [],
    requireTranslation: true,
  });
}

/**
 * Build slots + shuffled letter tiles for one target word.
 * Punctuation (if any) is always shown; a subset of letters starts revealed.
 */
export function buildFillPuzzle(target: string, seedReveal?: number[]): FillPuzzle {
  const text = target.trim().replace(/\s+/g, " ");
  const chars = Array.from(text);
  const letterIndices: number[] = [];

  const slots: FillSlot[] = chars.map((char, index) => {
    const kind = charKind(char);
    if (kind === "letter") letterIndices.push(index);
    return {
      index,
      char,
      kind,
      revealed: kind !== "letter",
    };
  });

  const letterCount = letterIndices.length;
  const budget = revealBudget(letterCount);
  const shuffledIdx = softShuffle([...letterIndices]);
  const toReveal =
    seedReveal && seedReveal.length
      ? seedReveal.filter((i) => letterIndices.includes(i)).slice(0, budget)
      : shuffledIdx.slice(0, budget);

  for (const i of toReveal) {
    slots[i].revealed = true;
  }

  const hiddenLetters = letterIndices
    .filter((i) => !slots[i].revealed)
    .map((i) => slots[i].char);

  const tiles: FillTile[] = softShuffle(hiddenLetters).map((char, i) => ({
    id: `t-${i}-${char}`,
    char,
  }));

  return {
    slots,
    tiles,
    answerNorm: normalizeFillAnswer(text),
    letterCount,
  };
}

/** Apply one hint: reveal the leftmost unfilled letter slot; returns its display char to remove from tiles. */
export function applyFillHint(
  slots: FillSlot[],
  placements: (string | null)[],
): { slots: FillSlot[]; removeChar: string | null; slotIndex: number } {
  const next = slots.map((s) => ({ ...s }));
  for (let i = 0; i < next.length; i += 1) {
    const slot = next[i];
    if (slot.kind !== "letter" || slot.revealed) continue;
    if (placements[i]) continue;
    next[i] = { ...slot, revealed: true };
    return { slots: next, removeChar: slot.char, slotIndex: i };
  }
  return { slots: next, removeChar: null, slotIndex: -1 };
}

/** Reveal every letter slot — used after repeated misses / Show answer. */
export function applyFillFullAnswer(slots: FillSlot[]): FillSlot[] {
  return slots.map((slot) =>
    slot.kind === "letter" ? { ...slot, revealed: true } : slot,
  );
}

/** Compose current answer from revealed slots + user placements. */
export function composeFillAnswer(slots: FillSlot[], placements: (string | null)[]) {
  return slots
    .map((slot, i) => {
      if (slot.kind === "space") return " ";
      if (slot.kind === "punct" || slot.revealed) return slot.char;
      return placements[i] ?? "";
    })
    .join("");
}

export function isFillComplete(slots: FillSlot[], placements: (string | null)[]) {
  return slots.every((slot, i) => {
    if (slot.kind !== "letter") return true;
    if (slot.revealed) return true;
    return Boolean(placements[i]);
  });
}

export function isFillCorrect(slots: FillSlot[], placements: (string | null)[], answerNorm: string) {
  return normalizeFillAnswer(composeFillAnswer(slots, placements)) === answerNorm;
}

/** First empty fillable slot index, or -1. */
export function nextFillSlotIndex(slots: FillSlot[], placements: (string | null)[], from = 0) {
  for (let i = from; i < slots.length; i += 1) {
    const slot = slots[i];
    if (slot.kind === "letter" && !slot.revealed && !placements[i]) return i;
  }
  for (let i = 0; i < from; i += 1) {
    const slot = slots[i];
    if (slot.kind === "letter" && !slot.revealed && !placements[i]) return i;
  }
  return -1;
}

/** Remove one tile matching `char` (case-insensitive), preferring exact case. */
export function takeTileForChar(tiles: FillTile[], char: string): { tiles: FillTile[]; taken: FillTile | null } {
  const exact = tiles.findIndex((t) => t.char === char);
  const idx =
    exact >= 0
      ? exact
      : tiles.findIndex((t) => t.char.toLocaleLowerCase() === char.toLocaleLowerCase());
  if (idx < 0) return { tiles, taken: null };
  const taken = tiles[idx];
  return { tiles: tiles.filter((_, i) => i !== idx), taken };
}
