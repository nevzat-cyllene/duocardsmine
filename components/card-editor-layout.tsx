"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { Folder, ImagePlus, Languages } from "lucide-react";

export type DefinitionLang = "tr" | "en";

const DEF_LANG_KEY = "wordnest-def-lang";

type CardEditorLayoutProps = {
  target: string;
  translation: string;
  example: string;
  onTargetChange: (value: string) => void;
  onTranslationChange: (value: string) => void;
  onExampleChange: (value: string) => void;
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
  const meaningTitle = defLang === "tr"
    ? `"${titleWord}" Kelimesinin Anlamı ve Kullanımı`
    : `Meaning and usage of "${titleWord}"`;
  const meaningBody = defLang === "tr" ? (meaningTr || meaningEn) : (meaningEn || meaningTr);
  const featuresTitle = defLang === "tr" ? "Özellikler" : "Features";
  const typeLabel = defLang === "tr" ? "Tür:" : "Type:";
  const usageLabel = defLang === "tr" ? "Yaygın Kullanım:" : "Common usage:";
  const commonUse = defLang === "tr" ? (commonUseTr || commonUseEn) : (commonUseEn || commonUseTr);

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-[420px] space-y-5 px-5 pb-12">
      <div className="relative flex items-start justify-center pt-3">
        <span className="absolute left-0 top-3 text-[#C8D0D8]" aria-hidden>
          <Folder size={28} strokeWidth={1.45} />
        </span>
        <div className="relative flex h-[84px] w-[84px] items-center justify-center">
          {imageUrl ? (
            <div className="relative h-[68px] w-[68px] overflow-hidden rounded-2xl bg-[#EEF2F6]">
              <Image src={imageUrl} alt="" fill sizes="68px" className="object-cover" />
            </div>
          ) : (
            <div className="flex h-[68px] w-[68px] items-center justify-center text-[#C8D0D8]">
              <ImagePlus size={38} strokeWidth={1.35} />
            </div>
          )}
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#00AEEF] text-[22px] font-light leading-none text-white shadow-md">+</span>
        </div>
      </div>

      <label className="block">
        <span className="text-[13px] font-medium text-[#00AEEF]">{targetLabel}</span>
        <div className="mt-1 flex items-end gap-2 border-b-2 border-[#00AEEF] pb-2.5">
          <input
            required
            autoFocus
            value={target}
            onChange={(event) => onTargetChange(event.target.value)}
            placeholder="seize"
            className="min-w-0 flex-1 bg-transparent text-[24px] font-semibold leading-tight text-[#212121] outline-none placeholder:text-[#B0B8C1]"
          />
          <span className="mb-0.5 text-[#00AEEF]"><Languages size={22} /></span>
        </div>
      </label>

      <label className="block">
        <span className="text-[13px] font-medium text-[#9AA3AD]">{nativeLabel}</span>
        <div className="mt-1 flex items-end gap-2 border-b border-[#D5DCE4] pb-2.5">
          <input
            value={translation}
            onChange={(event) => onTranslationChange(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[22px] font-medium leading-tight text-[#212121] outline-none"
          />
          <span className="mb-0.5 text-[#00AEEF]"><Languages size={22} /></span>
        </div>
      </label>

      <label className="block">
        <textarea
          value={example}
          onChange={(event) => onExampleChange(event.target.value)}
          placeholder={examplePlaceholder}
          rows={2}
          className="w-full resize-none border-0 border-b border-[#D5DCE4] bg-transparent pb-2.5 text-[16px] leading-6 text-[#333] outline-none placeholder:text-[#9AA3AD]"
        />
      </label>

      {exampleChips.length > 0 && (
        <div className="space-y-2.5">
          {exampleChips.map((chip) => {
            const selected = selectedExample === chip || example === chip;
            return (
              <button
                type="button"
                key={chip}
                onClick={() => onChooseExample(chip)}
                className={`block w-full rounded-[12px] border px-4 py-3 text-left text-[14px] leading-5 transition ${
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

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={saving || !target.trim()}
        className="mt-1 flex h-[54px] w-full items-center justify-center rounded-full bg-[#00AEEF] text-[16px] font-bold uppercase tracking-wide text-white shadow-[0_4px_12px_rgba(0,174,239,0.35)] disabled:opacity-50"
      >
        {submitLabel}
      </button>

      {showDictionary && (
        <section className="mt-2 rounded-[16px] bg-white px-4 py-4 shadow-[0_4px_16px_rgba(31,41,55,0.08)]">
          <div className="mb-3 flex items-start justify-between gap-2">
            <h2 className="text-[16px] font-bold leading-snug text-[#333]">{meaningTitle}</h2>
            <div className="flex shrink-0 gap-1.5 pt-0.5 text-[18px]">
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
          <p className="text-[14px] leading-6 text-[#555]">{meaningBody || "—"}</p>
          <h3 className="mt-4 text-[15px] font-bold text-[#333]">{featuresTitle}</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-[14px] leading-6 text-[#555]">
            <li><span className="font-bold text-[#333]">{typeLabel}</span> {partOfSpeech || "—"}</li>
            <li><span className="font-bold text-[#333]">{usageLabel}</span> {commonUse || "—"}</li>
          </ul>
        </section>
      )}
    </form>
  );
}
