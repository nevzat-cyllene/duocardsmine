/**
 * Keep learner card text classroom-safe (no sexual / graphic content).
 * Covers target, translation, definition, and examples — not only examples.
 */

const UNSAFE =
  /\b(sexual|sexually|sex\b|turn[\s-]?ons?|turn[\s-]?offs?|orgasm|porn|pornograph(?:y|ic)|nude|naked|erotic|fetish|horny|arousal|aroused|make\s+love|hook[\s-]?up|one[\s-]?night\s+stand|blowjob|handjob|vagina|penis|genital|intercourse|masturbat(?:e|ion)|bdsm|kinky|nsfw|cinsel|seks(?:üel|uel)?|pornografi(?:k)?|erotik|çıplak|orgazm|uyarıcı)\b/i;

export function isUnsafeLearnerText(text: string): boolean {
  // Switching a light/device on or off is an ordinary phrasal verb.
  return UNSAFE.test((text || "").replace(/\bturn[\s-]?(?:on|off)(?=\s+(?:the|a|an|your|my|his|her|our|their|this|that)\b)/gi, "switch"));
}

/** @deprecated use isUnsafeLearnerText */
export function isUnsafeExample(text: string): boolean {
  return isUnsafeLearnerText(text);
}

const SAFE_TARGET = "What's something interesting you recently learned?";
const SAFE_TRANSLATION = "Son zamanlarda öğrendiğiniz ilginç bir şey nedir?";
const SAFE_DEFINITION = "A friendly conversation question for everyday English practice.";
const SAFE_EXAMPLE = "She asked what's something interesting you recently learned.";
const SAFE_EXAMPLE_TR = "Son zamanlarda öğrendiğin ilginç bir şeyin ne olduğunu sordu.";

/** Neutral classroom sentence that still includes the headword when possible. */
export function safeFallbackExample(target: string, nativeGloss = ""): {
  english: string;
  turkish: string;
} {
  const word = (target || "this word").trim() || "this word";
  if (isUnsafeLearnerText(word)) {
    return { english: SAFE_EXAMPLE, turkish: SAFE_EXAMPLE_TR };
  }
  const gloss = (nativeGloss || word).trim() || word;
  return {
    english: `I practiced using "${word}" in a short sentence during today's lesson.`,
    turkish: `Bugünkü derste "${gloss}" ifadesini kısa bir cümlede kullandım.`,
  };
}

export function sanitizeExamplePair(
  english: string,
  turkish: string,
  target: string,
  nativeGloss = "",
): { english: string; turkish: string } {
  if (!isUnsafeLearnerText(english) && !isUnsafeLearnerText(turkish)) {
    return { english, turkish };
  }
  return safeFallbackExample(target, nativeGloss);
}

/** Display path: replace an unsafe card.example string in place. */
export function sanitizeExampleText(text: string, target: string): string {
  if (!isUnsafeLearnerText(text)) return text;
  return safeFallbackExample(target).english;
}

export type CardTextFields = {
  target: string;
  translation: string | null;
  definition?: string | null;
  example: string | null;
  example_translation: string | null;
};

/**
 * Sanitize target + translation + example. When the headword itself is unsafe,
 * replace the whole card text with a neutral conversation prompt.
 */
export function sanitizeCardTextFields<T extends CardTextFields>(card: T, preserveOriginal = false): T {
  // Authored English cards are source material, never silently rewrite them.
  if (preserveOriginal) return card;
  const target = (card.target || "").trim();
  const translation = (card.translation || "").trim();
  const definition = (card.definition || "").trim();
  const example = (card.example || "").trim();
  const exampleTr = (card.example_translation || "").trim();

  const headUnsafe =
    isUnsafeLearnerText(target) ||
    isUnsafeLearnerText(translation) ||
    isUnsafeLearnerText(definition);

  if (headUnsafe) {
    return {
      ...card,
      target: SAFE_TARGET,
      translation: SAFE_TRANSLATION,
      definition: SAFE_DEFINITION,
      example: SAFE_EXAMPLE,
      example_translation: SAFE_EXAMPLE_TR,
    };
  }

  if (!example || (!isUnsafeLearnerText(example) && !isUnsafeLearnerText(exampleTr))) {
    return card;
  }

  const safe = sanitizeExamplePair(example, exampleTr, target, translation);
  return {
    ...card,
    example: safe.english,
    example_translation: safe.turkish,
  };
}

export function cardTextNeedsHeal(before: CardTextFields, after: CardTextFields): boolean {
  return (
    before.target !== after.target ||
    (before.translation || "") !== (after.translation || "") ||
    (before.definition || "") !== (after.definition || "") ||
    (before.example || "") !== (after.example || "") ||
    (before.example_translation || "") !== (after.example_translation || "")
  );
}
