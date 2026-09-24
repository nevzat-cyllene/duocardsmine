"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { Folder, ImagePlus, Languages } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";

export type DefinitionLang = "tr" | "en";

const DEF_LANG_KEY = "wordnest-def-lang";

export type DictionaryExample = {
  english: string;
  turkish?: string;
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
  error?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  imageUrl?: string | null;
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
  error,
  onSubmit,
  imageUrl,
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
  examplePlaceholder = "Example of usage (English)",
}: CardEditorLayoutProps) {
  const [defLang, setDefLang] = useState<DefinitionLang>("tr");

  useEffect(() => {
    const stored = window.localStorage.getItem(DEF_LANG_KEY);
    if (stored === "tr" || stored === "en") setDefLang(stored);
  }, []);

  function chooseLang(lang: DefinitionLang) {
    setDefLang(lang);
    window.localStorage.setItem(DEF_LANG_KEY, lang);
  }

  const titleWord = target.trim() || "…";
  const tr = defLang === "tr";
  const meaningTitle = tr
    ? `"${titleWord}" Kelimesinin Anlamı ve Kullanımı`
    : `Understanding "${titleWord}"`;
  const meaningLabel = tr ? "Anlam:" : "Meaning:";
  const synonymsLabel = tr ? "Eş anlamlar:" : "Synonyms:";
  const howToUseTitle = tr ? `"${titleWord}" Nasıl Kullanılır` : `How to Use "${titleWord}"`;
  const examplesTitle = tr ? "Kullanım Örnekleri" : "Examples of Usage";
  const featuresTitle = tr ? "Özellikler" : "Features";
  const typeLabel = tr ? "Tür:" : "Type:";
  const usageLabel = tr ? "Yaygın Kullanım:" : "Common usage:";
  const phoneticLabel = tr ? "Telaffuz:" : "Pronunciation:";
  const meaningBody = tr ? (meaningTr || meaningEn) : (meaningEn || meaningTr);
  const commonUse = tr ? (commonUseTr || commonUseEn) : (commonUseEn || commonUseTr);
  const visibleSynonyms = synonyms.filter(Boolean).slice(0, 8);
  const visibleExamples = dictionaryExamples.filter((item) => item.english).slice(0, 3);

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-[400px] space-y-4 px-5 pb-10 font-[Roboto,system-ui,sans-serif]">
      <div className="relative flex items-start justify-center pt-2">
        <span className="absolute left-0 top-2 text-[#C8D0D8]" aria-hidden>
          <Folder size={26} strokeWidth={1.45} />
        </span>
        <div className="relative flex h-[76px] w-[76px] items-center justify-center">
          {imageUrl ? (
            <div className="relative h-[60px] w-[60px] overflow-hidden rounded-[14px] bg-[#EEF2F6]">
              <Image src={imageUrl} alt="" fill sizes="60px" className="object-cover" />
            </div>
          ) : (
            <div className="flex h-[60px] w-[60px] items-center justify-center text-[#C8D0D8]">
              <ImagePlus size={34} strokeWidth={1.35} />
            </div>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#00AEEF] text-[18px] font-light leading-none text-white shadow-md">+</span>
        </div>
      </div>

      <label className="block">
        <span className="text-[12px] font-medium text-[#00AEEF]">{targetLabel}</span>
        <div className="mt-0.5 flex items-end gap-2 border-b-2 border-[#00AEEF] pb-2">
          <input
            required
            autoFocus
            value={target}
            onChange={(event) => onTargetChange(event.target.value)}
            placeholder="seize"
            className="min-w-0 flex-1 bg-transparent text-[20px] font-medium leading-snug text-[#212121] outline-none placeholder:text-[#B0B8C1]"
          />
          <button
            type="button"
            aria-label="Lookup word"
            disabled={lookingUp || !target.trim()}
            onClick={() => onLookupTarget?.()}
            className="mb-0.5 text-[#00AEEF] transition active:scale-90 disabled:opacity-40"
          >
            <Languages size={20} />
          </button>
        </div>
      </label>

      <label className="block">
        <span className="text-[12px] font-medium text-[#9AA3AD]">{nativeLabel}</span>
        <div className="mt-0.5 flex items-end gap-2 border-b border-[#D5DCE4] pb-2">
          <input
            value={translation}
            onChange={(event) => onTranslationChange(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[18px] font-normal leading-snug text-[#212121] outline-none"
          />
          <button
            type="button"
            aria-label="Lookup translation"
            disabled={lookingUp || !target.trim()}
            onClick={() => (onLookupNative || onLookupTarget)?.()}
            className="mb-0.5 text-[#00AEEF] transition active:scale-90 disabled:opacity-40"
          >
            <Languages size={20} />
          </button>
        </div>
      </label>

      <label className="block">
        <textarea
          value={example}
          onChange={(event) => onExampleChange(event.target.value)}
          onFocus={() => onExampleFocus?.()}
          placeholder={examplePlaceholder}
          rows={2}
          className="w-full resize-none border-0 border-b border-[#D5DCE4] bg-transparent pb-2 text-[14px] leading-5 text-[#333] outline-none placeholder:text-[#9AA3AD]"
        />
      </label>

      {examplesLoading && exampleChips.length === 0 && (
        <p className="text-[12px] text-[#9AA3AD]">{tr ? "Örnekler hazırlanıyor…" : "Loading examples…"}</p>
      )}

      {exampleChips.length > 0 && (
        <div className="space-y-2">
          {exampleChips.map((chip) => {
            const selected = selectedExample === chip || example === chip;
            return (
              <button
                type="button"
                key={chip}
                onClick={() => onChooseExample(chip)}
                className={`block w-full rounded-[10px] border px-3.5 py-2.5 text-left text-[13px] leading-[1.35] transition ${
                  selected
                    ? "border-[#66BB6A] bg-[#E8F5E9] text-[#2E7D32]"
                    : "border-[#A5D6A7] bg-white text-[#388E3C]"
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
        disabled={saving || !target.trim()}
        className="mt-1 flex h-[48px] w-full items-center justify-center rounded-full bg-[#00AEEF] text-[15px] font-bold uppercase tracking-wide text-white shadow-[0_4px_12px_rgba(0,174,239,0.35)] disabled:opacity-50"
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
                aria-label="Turkish definition"
                onClick={() => chooseLang("tr")}
                className={`rounded-md px-0.5 transition ${defLang === "tr" ? "scale-110 ring-2 ring-[#00AEEF]/40" : "opacity-70"}`}
              >
                🇹🇷
              </button>
              <button
                type="button"
                aria-label="English definition"
                onClick={() => chooseLang("en")}
                className={`rounded-md px-0.5 transition ${defLang === "en" ? "scale-110 ring-2 ring-[#00AEEF]/40" : "opacity-70"}`}
              >
                🇬🇧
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
                  <div key={item.english} className="flex items-start gap-2">
                    <SpeakButton text={item.english} size={18} className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="example-dotted text-[13px] leading-5 text-[#555]">{item.english}</p>
                      {tr && item.turkish ? (
                        <p className="mt-1 text-[12px] leading-4 text-[#9AA3AD]">{item.turkish}</p>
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

          <p className="mt-5 text-center text-[11px] text-[#B0B8C1]">
            {tr ? "AI destekli sözlük içeriği" : "AI generated dictionary details"}
          </p>
        </section>
      )}
    </form>
  );
}
