/**
 * Keep learner examples classroom-safe (no sexual / graphic content).
 */

const UNSAFE =
  /\b(sexual|sexually|turn[\s-]?ons?|turn[\s-]?offs?|orgasm|porn|pornograph(?:y|ic)|nude|naked|erotic|fetish|horny|arousal|aroused|make\s+love|hook[\s-]?up|one[\s-]?night\s+stand|blowjob|handjob|vagina|penis|genital|intercourse|masturbat(?:e|ion)|bdsm|kinky|nsfw)\b/i;

export function isUnsafeExample(text: string): boolean {
  return UNSAFE.test(text || "");
}

/** Neutral classroom sentence that still includes the headword when possible. */
export function safeFallbackExample(target: string, nativeGloss = ""): {
  english: string;
  turkish: string;
} {
  const word = (target || "this word").trim() || "this word";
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
  if (!isUnsafeExample(english) && !isUnsafeExample(turkish)) {
    return { english, turkish };
  }
  return safeFallbackExample(target, nativeGloss);
}

/** Display path: replace an unsafe card.example string in place. */
export function sanitizeExampleText(text: string, target: string): string {
  if (!isUnsafeExample(text)) return text;
  return safeFallbackExample(target).english;
}
