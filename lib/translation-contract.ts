export const MAX_TRANSLATION_LENGTH = 2000;

export type TranslationRequest = {
  text: string;
  from: string;
  to: string;
  /** The editor accepts either the study language or the learner's native language. */
  card?: boolean;
  alternative?: boolean;
  previousTranslations?: string[];
};

export type TranslationResult = {
  translation: string;
  target: string;
  inputLanguage: string;
  alternativeAvailable: boolean;
};
