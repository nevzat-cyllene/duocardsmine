import type { PracticeCard } from "@/lib/practice-types";
import { softShuffle } from "@/lib/practice-priority";

/** Minimum assistant turns before the same focus word may return. */
export const FOCUS_REUSE_GAP = 8;

export type FocusUsage = {
  /** card id → last turn index when it was the primary focus (0-based). */
  lastUsedAt: Map<string, number>;
  /** Current turn index (increments each assistant round). */
  turnIndex: number;
};

export function createFocusUsage(): FocusUsage {
  return { lastUsedAt: new Map(), turnIndex: 0 };
}

export function cardPayload(card: PracticeCard) {
  return {
    target: card.target,
    translation: card.translation,
    example: card.example,
    example_translation: card.example_translation,
  };
}

/**
 * Pick exactly one primary focus card for this turn.
 * Prefer cards not used yet, or last used at least FOCUS_REUSE_GAP turns ago.
 * When recycling after the gap, prefer a different context (caller + AI handle framing).
 */
export function pickPrimaryFocus(
  queue: PracticeCard[],
  usage: FocusUsage,
): PracticeCard | null {
  const eligible = queue.filter((c) => Boolean(c.target?.trim()));
  if (!eligible.length) return null;

  const turn = usage.turnIndex;
  const cooled = eligible.filter((card) => {
    const last = usage.lastUsedAt.get(card.id);
    if (last == null) return true;
    return turn - last >= FOCUS_REUSE_GAP;
  });

  const pool = softShuffle(cooled.length ? cooled : eligible);
  // Prefer never-used first within the cooled set.
  const neverUsed = pool.filter((c) => !usage.lastUsedAt.has(c.id));
  const pick = (neverUsed.length ? neverUsed : pool)[0] || null;
  return pick;
}

export function markFocusUsed(usage: FocusUsage, cardId: string) {
  usage.lastUsedAt.set(cardId, usage.turnIndex);
  usage.turnIndex += 1;
}

/** Natural offline fallback when the AI route fails — never invent weird collocations. */
export function naturalFocusFallback(
  primary: PracticeCard | null,
  pool: PracticeCard[],
  opts?: { lastAnswer?: string; mode?: "speak" | "listen" },
): {
  prompt: string;
  promptTr: string;
  suggestions: Array<{ en: string; tr: string }>;
} {
  const card = primary || pool[0];
  const target = card?.target?.trim() || "this";
  const example = card?.example?.trim() || "";
  const exampleTr = card?.example_translation?.trim() || "";
  const gloss = card?.translation?.trim() || "";
  const answered = Boolean(opts?.lastAnswer?.trim());
  const mode = opts?.mode || "speak";

  let question: string;
  let questionTr: string;

  if (example && mode === "listen") {
    question = example;
    questionTr = exampleTr || example;
  } else if (example && mode === "speak") {
    question = `You might say: "${example}" — when would you use that?`;
    questionTr = exampleTr
      ? `Şöyle diyebilirsin: "${exampleTr}" — bunu ne zaman kullanırsın?`
      : `Şöyle diyebilirsin: "${example}" — bunu ne zaman kullanırsın?`;
  } else {
    question = `When would you say "${target}"?`;
    questionTr = `"${target}" ifadesini ne zaman kullanırsın?`;
  }

  const prompt = answered
    ? `Nice — thanks for sharing. Let's keep practicing: ${question}`
    : question;
  const promptTr = answered
    ? `Güzel, teşekkürler. Pratikte kalalım: ${questionTr}`
    : questionTr;

  const s1En =
    example ||
    (gloss
      ? `I use "${target}" when I mean ${gloss}.`
      : `I try to use "${target}" when it fits.`);
  const s1Tr =
    exampleTr ||
    gloss ||
    s1En;

  const s2En = `I'm not sure — can you give me another example with "${target}"?`;
  const s2Tr = `Emin değilim — "${target}" ile başka bir örnek verebilir misin?`;

  return {
    prompt,
    promptTr,
    suggestions: [
      { en: s1En, tr: s1Tr },
      { en: s2En, tr: s2Tr },
    ],
  };
}
