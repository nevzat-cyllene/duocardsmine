import type { TranslationResult } from "@/lib/translation-contract";

/** Letters that identify a language even in a short phrase. Shared letters are not decisive. */
const MARKS: Record<string, RegExp> = {
  tr: /[ğüşıöçĞÜŞİÖÇ]/u,
  de: /[äöüßÄÖÜ]/u,
  ku: /[êîûÊÎÛ]/u,
  fr: /[àâçéèêëîïôùûüÿœÀÂÇÉÈÊËÎÏÔÙÛÜŸŒ]/u,
  es: /[ñáéíóúü¿¡ÑÁÉÍÓÚÜ]/u,
};

export function bearsLanguageMarks(language: string, value: string) {
  return Boolean(MARKS[language]?.test(value));
}

function comparable(text: string) {
  return text.normalize("NFKC").trim().toLocaleLowerCase().replace(/[.!?]+$/u, "");
}

/**
 * The top box is what the learner typed, unless that text is clearly their
 * native language and we received a study-language wording for it.
 * A model that mislabels the input must not drop the native gloss into the top box.
 */
export function settleCardFields(
  typed: string,
  from: string,
  to: string,
  card: boolean,
  raw: Partial<TranslationResult> | null | undefined,
): Pick<TranslationResult, "target" | "translation" | "inputLanguage"> | null {
  const text = typed.trim();
  if (!text) return null;
  const modelTarget = typeof raw?.target === "string" ? raw.target.trim() : "";
  const modelTranslation = typeof raw?.translation === "string" ? raw.translation.trim() : "";
  const same = (left: string, right: string) => comparable(left) === comparable(right);
  const nativeMarked = (value: string) => bearsLanguageMarks(to, value) && !bearsLanguageMarks(from, value);
  const claimsNative = Boolean(card && from !== to && raw?.inputLanguage === to);

  if (claimsNative && nativeMarked(text)) {
    if (!modelTarget || same(modelTarget, text) || nativeMarked(modelTarget)) return null;
    return { target: modelTarget, translation: text, inputLanguage: to };
  }

  const distinct = [modelTranslation, modelTarget].filter((value) => value && !same(value, text));
  const gloss = distinct.find((value) => nativeMarked(value)) || distinct[0];
  if (!gloss) return null;
  return { target: text, translation: gloss, inputLanguage: from };
}
