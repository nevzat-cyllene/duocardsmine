import { groqJson } from "@/lib/ai/groq";
import { shouldReverseCardInput } from "@/lib/card-field-placement";
import { appLanguageEnglishName, type AppLanguageCode } from "@/lib/language-labels";
import { MAX_TRANSLATION_LENGTH, type TranslationRequest, type TranslationResult } from "@/lib/translation-contract";

function comparable(text: string) {
  return text.normalize("NFKC").trim().toLocaleLowerCase().replace(/[.!?]+$/u, "").replace(/\s+/gu, " ");
}

type ModelTranslation = {
  translation?: unknown;
  inputLanguage?: unknown;
  alternativeAvailable?: unknown;
};

/**
 * Plain Groq translation for cards and practice:
 * send the user's text and ask for a translation into the target language.
 */
export async function translateText(request: TranslationRequest, signal?: AbortSignal): Promise<TranslationResult> {
  const { from, to, card = false, alternative = false } = request;
  const text = request.text.trim();
  if (!text || text.length > MAX_TRANSLATION_LENGTH) throw new Error("INVALID_TEXT");

  if (from === to) {
    return {
      target: text,
      translation: text,
      inputLanguage: from,
      alternativeAvailable: false,
    };
  }

  const sourceName = appLanguageEnglishName(from as AppLanguageCode);
  const targetName = appLanguageEnglishName(to as AppLanguageCode);
  const previous = (request.previousTranslations || []).slice(-8);
  const phrase = text.split(/\s+/u).filter(Boolean).length >= 2;
  const deadline = AbortSignal.timeout(45000);
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;

  const lines = [`Translate into ${targetName}.`];
  if (card) {
    lines.push(
      `If the text is already in ${targetName}, translate it into ${sourceName} instead and set inputLanguage to "${to}". Otherwise set inputLanguage to "${from}".`,
    );
  } else {
    lines.push(`Set inputLanguage to "${from}".`);
  }
  if (alternative && previous.length) {
    lines.push(
      `Provide a different translation from these: ${JSON.stringify(previous)}. If none exists, reuse the latest one and set alternativeAvailable to false.`,
    );
  }
  lines.push('Return only JSON {"translation":"translated text","inputLanguage":"language code","alternativeAvailable":true}.');

  const result = await groqJson<ModelTranslation>(lines.join("\n"), text, phrase ? {
    model: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
    temperature: alternative ? 0.35 : 0.2,
    finalContentOnly: true,
    signal: requestSignal,
    timeoutMs: 20000,
    maxAttempts: 1,
    maxCompletionTokens: 4096,
  } : {
    model: process.env.GROQ_TRANSLATION_MODEL || "openai/gpt-oss-120b",
    temperature: alternative ? 0.2 : 0,
    reasoningEffort: "medium",
    finalContentOnly: true,
    signal: requestSignal,
    timeoutMs: 20000,
    maxAttempts: 1,
    maxCompletionTokens: 4096,
  });

  const output = typeof result?.translation === "string" ? result.translation.trim() : "";
  if (!output || output.length > MAX_TRANSLATION_LENGTH * 4) throw new Error("INVALID_TRANSLATION");

  const reverse = card && shouldReverseCardInput(text, from, to, result?.inputLanguage, output);
  const distinct = !previous.some((entry) => comparable(entry) === comparable(output));
  return {
    target: reverse ? output : text,
    translation: reverse ? text : output,
    inputLanguage: reverse ? to : from,
    alternativeAvailable: !alternative || (result.alternativeAvailable !== false && distinct),
  };
}
