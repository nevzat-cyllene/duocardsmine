"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Folder, ImagePlus, Languages, Loader2, X } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { LanguageFlag } from "@/components/language-flag";
import { CardFaceIcon } from "@/components/card-face-icon";
import { useLanguage, type AppLanguage } from "@/components/language-provider";
import { t, type UiLanguage } from "@/lib/i18n";
import { APP_LANGUAGE_LABELS } from "@/lib/language-labels";
import { isUiLanguage } from "@/lib/language-boot";
import { prefetchSpeechQueue } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { readLearnOptions } from "@/lib/learn-options";
import { isGenericCardImage, isJunkImage } from "@/lib/card-image";

/** Dictionary pane: learner native vs study/target language (not hard-coded TR/EN). */
export type DefinitionPane = "native" | "study";

const DEF_PANE_KEY = "wordnest-def-pane";

export type DictionaryExample = {
  english: string;
  turkish?: string;
};

export type DuplicateActions = {
  onEditOriginal: () => void;
  onResetProgress: () => void;
  busy?: boolean;
};

type CardEditorLayoutProps = {
  target: string;
  translation: string;
  example: string;
  onTargetChange: (value: string) => void;
  onTranslationChange: (value: string) => void;
  onExampleChange: (value: string) => void;
  onExampleFocus?: () => void;
  examplesLoading?: boolean;
  onLookupTarget?: () => void;
  onLookupNative?: () => void;
  lookingUp?: boolean;
  exampleChips: string[];
  selectedExample?: string;
  onChooseExample: (english: string) => void;
  saving?: boolean;
  saveDisabled?: boolean;
  duplicate?: DuplicateActions | null;
  error?: string;
  translationNotice?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  imageUrl?: string | null;
  iconKey?: string | null;
  meaningHint?: string | null;
  meaningTr: string;
  meaningEn: string;
  partOfSpeech: string;
  commonUseTr: string;
  commonUseEn: string;
  synonyms?: string[];
  dictionaryExamples?: DictionaryExample[];
  phonetic?: string;
  showDictionary: boolean;
  submitLabel: string;
  targetLabel?: string;
  nativeLabel?: string;
  targetPlaceholder?: string;
  examplePlaceholder?: string;
};

export function CardEditorLayout({
  target,
  translation,
  example,
  onTargetChange,
  onTranslationChange,
  onExampleChange,
  onExampleFocus,
  examplesLoading,
  onLookupTarget,
  onLookupNative,
  lookingUp,
  exampleChips,
  selectedExample,
  onChooseExample,
  saving,
  saveDisabled,
  duplicate,
  error,
  translationNotice,
  onSubmit,
  imageUrl,
  iconKey = null,
  meaningHint = null,
  meaningTr,
  meaningEn,
  partOfSpeech,
  commonUseTr,
  commonUseEn,
  synonyms = [],
  dictionaryExamples = [],
  phonetic = "",
  showDictionary,
  submitLabel,
  targetLabel = "English",
  nativeLabel = "Turkish",
  targetPlaceholder,
  examplePlaceholder = "Example of usage",
}: CardEditorLayoutProps) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const wordPlaceholder = targetPlaceholder || t(language, "targetWordPlaceholder");
  const [pane, setPane] = useState<DefinitionPane>("native");
  const targetRef = useRef<HTMLTextAreaElement>(null);
  const translationRef = useRef<HTMLTextAreaElement>(null);
  const exampleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(DEF_PANE_KEY);
    if (stored === "native" || stored === "study") setPane(stored);
  }, []);

  // Keep every clause visible, including pasted multi-line sentences and translations.
  useEffect(() => {
    const elements = [targetRef.current, translationRef.current, exampleRef.current].filter((el): el is HTMLTextAreaElement => Boolean(el));
    const resize = () => {
      for (const el of elements) {
        el.style.height = "0px";
        el.style.height = `${Math.max(32, el.scrollHeight)}px`;
      }
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [target, translation, example]);

  function choosePane(next: DefinitionPane) {
    setPane(next);
    window.localStorage.setItem(DEF_PANE_KEY, next);
  }

  function useBrackets() {
    const base = target.replace(/\s*\[[^\]]*\]\s*$/, "").trimEnd();
    const next = `${base} []`;
    onTargetChange(next);
    window.requestAnimationFrame(() => {
      const el = targetRef.current;
      if (!el) return;
      el.focus();
      const caret = next.length - 1;
      el.setSelectionRange(caret, caret);
    });
  }

  const titleWord = target.trim() || "…";
  // meaningTr = native-language explanation; meaningEn = study/target-language explanation.
  const englishStudy = (targetLanguage || "en") === "en";
  const meaningBody = englishStudy ? (pane === "native" ? meaningTr : meaningEn) : pane === "native" ? (meaningTr || meaningEn) : (meaningEn || meaningTr);
  const commonUse = englishStudy ? (pane === "native" ? commonUseTr : commonUseEn) : pane === "native" ? (commonUseTr || commonUseEn) : (commonUseEn || commonUseTr);
  const nativeCode = (nativeLanguage || "tr") as AppLanguage;
  const studyCode = (targetLanguage || "en") as AppLanguage;
  // Dictionary chrome follows the selected pane (TR info → Turkish labels, EN → English), not UI lang.
  const paneLangRaw = pane === "native" ? nativeCode : studyCode;
  const dictLang: UiLanguage = isUiLanguage(paneLangRaw) ? paneLangRaw : language;
  const meaningTitle = t(dictLang, "meaningOfWord").replaceAll("{w}", titleWord);
  const meaningLabel = t(dictLang, "meaningColon");
  const synonymsLabel = t(dictLang, "synonymsColon");
  const howToUseTitle = t(dictLang, "howToUseWord").replaceAll("{w}", titleWord);
  const examplesTitle = t(dictLang, "examplesOfUsage");
  const featuresTitle = t(dictLang, "features");
  const typeLabel = t(dictLang, "typeColon");
  const usageLabel = t(dictLang, "commonUsageColon");
  const phoneticLabel = t(dictLang, "pronunciationColon");
  const visibleSynonyms = synonyms.filter(Boolean).slice(0, 8);
  const visibleExamples = dictionaryExamples.filter((item) => item.english).slice(0, 3);
  const examplePrefetchKey = visibleExamples.map((item) => item.english).join("\n");
  const studySpeechLang = appLangToSpeechLang(targetLanguage || "en", readLearnOptions().accent);

  useEffect(() => {
    if (!examplePrefetchKey) return;
    const lines = examplePrefetchKey.split("\n").filter(Boolean);
    void prefetchSpeechQueue(lines, { lang: studySpeechLang });
  }, [examplePrefetchKey, studySpeechLang]);
  const disabled = Boolean(saving || !target.trim() || saveDisabled || duplicate);
  const translateLabel = lookingUp ? t(language, "translating") : translation.trim() ? t(language, "translateAlternative") : t(language, "translateText");

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-[420px] space-y-2.5 px-3 pb-10 font-[Roboto,system-ui,sans-serif]">
      <div className="relative flex items-center justify-center pb-1 pt-1">
        <button
          type="button"
          aria-label="Deck"
          className="absolute left-0 top-1/2 flex h-9 w-10 -translate-y-1/2 items-center justify-center rounded-[8px] bg-white text-[#9AA3AD] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
        >
          <Folder size={18} strokeWidth={1.7} />
        </button>
        <div className="relative flex h-[128px] w-[128px] items-center justify-center">
          {imageUrl && !isJunkImage(imageUrl) && !isGenericCardImage(imageUrl) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="h-[124px] w-[124px] object-contain" />
          ) : target.trim().length >= 2 ? (
            <CardFaceIcon
              iconKey={iconKey}
              target={target}
              meaningHint={meaningHint || translation || meaningTr}
              partOfSpeech={partOfSpeech}
              size="front"
            />
          ) : (
            <div className="flex h-[124px] w-[124px] items-center justify-center text-[#C8D0D8]">
              <ImagePlus size={40} strokeWidth={1.3} />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-[6px] border-b-2 border-[#00AEEF] bg-white px-4 pb-1.5 pt-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <label className="block">
          <span className="text-[12px] font-normal text-[#00AEEF]">{targetLabel}</span>
          <div className="mt-0.5 flex items-center gap-2">
            <textarea
              ref={targetRef}
              required
              autoFocus
              rows={1}
              disabled={saving}
              value={target}
              onChange={(event) => onTargetChange(event.target.value)}
              placeholder={wordPlaceholder}
              className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-1 text-[18px] font-normal leading-6 text-[#212121] outline-none placeholder:text-[#B0B8C1]"
            />
            <button
              type="button"
              aria-label={translateLabel}
              title={translateLabel}
              aria-busy={lookingUp || undefined}
              disabled={!target.trim() || lookingUp || saving}
              onClick={() => onLookupTarget?.()}
              className="relative flex h-8 w-8 shrink-0 items-center justify-center text-[#00AEEF] transition active:scale-90 disabled:opacity-40"
            >
              {lookingUp ? (
                <Loader2 size={24} strokeWidth={2.2} className="animate-spin" />
              ) : (
                <Languages size={24} strokeWidth={1.9} />
              )}
            </button>
          </div>
        </label>
      </div>

      {duplicate && (
        <div className="py-1 text-center text-[14px] leading-6 text-[#D32F2F]">
          <p>{t(language, "duplicatedCard")}</p>
          <p className="mt-0.5">
            <button type="button" disabled={duplicate.busy} onClick={duplicate.onEditOriginal} className="underline underline-offset-2">
              {t(language, "editOriginal")}
            </button>
            {" |"}
            <button type="button" disabled={duplicate.busy} onClick={useBrackets} className="underline underline-offset-2">
              {t(language, "useBrackets")}
            </button>
            {"| "}
            <button type="button" disabled={duplicate.busy} onClick={duplicate.onResetProgress} className="underline underline-offset-2 disabled:opacity-60">
              {t(language, "resetProgress")}
            </button>
          </p>
        </div>
      )}

      <div className="relative rounded-[6px] bg-white px-4 pb-2 pt-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <label className="block">
          <span className="text-[12px] font-normal text-[#9AA3AD]">{nativeLabel}</span>
          <div className="mt-0.5 flex items-center gap-2">
            <textarea
              ref={translationRef}
              rows={1}
              disabled={saving}
              value={translation}
              onChange={(event) => onTranslationChange(event.target.value)}
              className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-1 text-[18px] font-normal leading-6 text-[#212121] outline-none"
            />
            <button
              type="button"
              aria-label={translateLabel}
              title={translateLabel}
              aria-busy={lookingUp || undefined}
              disabled={!target.trim() || lookingUp || saving}
              onClick={() => (onLookupNative || onLookupTarget)?.()}
              className="relative flex h-8 w-8 shrink-0 items-center justify-center text-[#C5CDD5] transition active:scale-90 disabled:opacity-60"
            >
              {lookingUp ? (
                <Loader2 size={24} strokeWidth={2.2} className="animate-spin text-[#00AEEF]" />
              ) : (
                <Languages size={24} strokeWidth={1.9} />
              )}
            </button>
          </div>
        </label>
        {lookingUp && !translation.trim() ? (
          <div className="editor-gloss-progress" aria-hidden>
            <div className="editor-gloss-progress-bar" />
          </div>
        ) : null}
      </div>

      {translationNotice && <p role="status" className="px-1 text-[13px] text-[#64748B]">{translationNotice}</p>}

      <div className="relative mt-2 rounded-[6px] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <textarea
          ref={exampleRef}
          value={example}
          disabled={saving}
          onChange={(event) => onExampleChange(event.target.value)}
          onFocus={() => onExampleFocus?.()}
          placeholder={examplePlaceholder}
          rows={1}
          className={`block w-full resize-none overflow-hidden border-0 bg-transparent text-[17px] leading-7 text-[#333] outline-none placeholder:text-[#9AA3AD] ${
            example.trim() ? "pr-8" : ""
          }`}
        />
        {example.trim() ? (
          <button
            type="button"
            aria-label={t(language, "delete")}
            onClick={() => onExampleChange("")}
            className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B] shadow-sm transition hover:bg-[#E2E8F0] hover:text-[#0EA5E9] active:scale-90"
          >
            <X size={16} strokeWidth={2.5} />
          </button>
        ) : null}
      </div>

      {examplesLoading && exampleChips.length === 0 && (
        <div
          className="-mt-1 space-y-1.5"
          aria-busy="true"
          aria-label={t(language, "loadingExamples")}
        >
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="editor-chip-shimmer h-[34px] w-full rounded-[8px]"
              style={{ animationDelay: `${index * 90}ms` }}
            />
          ))}
        </div>
      )}

      {exampleChips.length > 0 && (
        <div className="-mt-1 space-y-1.5">
          {exampleChips.map((chip, index) => {
            const selected = selectedExample === chip || example === chip;
            return (
              <button
                type="button"
                key={chip}
                onClick={() => onChooseExample(chip)}
                style={{ animationDelay: `${index * 45}ms` }}
                className={`editor-chip-in block w-full rounded-[8px] px-3 py-1.5 text-left text-[14px] leading-[1.3] text-[#4CAF50] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition active:scale-[.99] ${
                  selected ? "bg-[#E8F5E9]" : "bg-white"
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-[13px] text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={disabled}
        className="mx-auto mt-3 flex h-[52px] w-[80%] items-center justify-center rounded-full bg-[#00AEEF] text-[16px] font-bold uppercase tracking-wide text-white shadow-[0_4px_12px_rgba(0,174,239,0.35)] transition active:scale-[.98] disabled:bg-[#7FD8F7] disabled:shadow-none"
      >
        {submitLabel}
      </button>

      {showDictionary && (
        <section className="mt-1 rounded-[14px] bg-white px-4 py-4 shadow-[0_4px_16px_rgba(31,41,55,0.08)]">
          <div className="mb-3 flex items-start justify-between gap-2">
            <h2 className="text-[15px] font-bold leading-snug text-[#333]">{meaningTitle}</h2>
            <div className="flex shrink-0 gap-1 pt-0.5 text-[16px]">
              <button
                type="button"
                aria-label={nativeLabel}
                onClick={() => choosePane("native")}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${pane === "native" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
              >
                <LanguageFlag
                  flag={APP_LANGUAGE_LABELS[nativeCode]?.flag || "🏳️"}
                  alt={nativeLabel}
                  size={14}
                />
                {nativeCode.toUpperCase()}
              </button>
              <button
                type="button"
                aria-label={targetLabel}
                onClick={() => choosePane("study")}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${pane === "study" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
              >
                <LanguageFlag
                  flag={APP_LANGUAGE_LABELS[studyCode]?.flag || "🏳️"}
                  alt={targetLabel}
                  size={14}
                />
                {studyCode.toUpperCase()}
              </button>
            </div>
          </div>

          <div className="space-y-3 text-[13px] leading-5 text-[#555]">
            <p>
              <span className="font-bold text-[#333]">{meaningLabel}</span>{" "}
              {meaningBody || "—"}
            </p>

            {phonetic ? (
              <p>
                <span className="font-bold text-[#333]">{phoneticLabel}</span>{" "}
                <span className="font-mono tracking-wide">{phonetic}</span>
              </p>
            ) : null}

            {visibleSynonyms.length > 0 && (
              <div>
                <p className="font-bold text-[#333]">{synonymsLabel}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {visibleSynonyms.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <h3 className="mt-5 text-[15px] font-bold leading-snug text-[#333]">{howToUseTitle}</h3>
          <p className="mt-2 text-[13px] leading-5 text-[#555]">{commonUse || "—"}</p>

          {visibleExamples.length > 0 && (
            <>
              <h3 className="mt-5 text-[15px] font-bold leading-snug text-[#333]">{examplesTitle}</h3>
              <div className="mt-2.5 space-y-3">
                {visibleExamples.map((item) => (
                  <div key={item.english} className="speak-prose">
                    <SpeakButton text={item.english} size={18} lang={studySpeechLang} />
                    <div className="min-w-0 flex-1">
                      <p className="speak-prose-text example-dotted text-[13px] leading-5 text-[#555]">{item.english}</p>
                      {pane === "native" && item.turkish ? (
                        <p className="prose-sentence mt-1 text-[12px] leading-4 text-[#9AA3AD]">{item.turkish}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <h3 className="mt-5 text-[14px] font-bold text-[#333]">{featuresTitle}</h3>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-[13px] leading-5 text-[#555]">
            <li><span className="font-bold text-[#333]">{typeLabel}</span> {partOfSpeech || "—"}</li>
            <li><span className="font-bold text-[#333]">{usageLabel}</span> {commonUse || "—"}</li>
          </ul>
        </section>
      )}
    </form>
  );
}
