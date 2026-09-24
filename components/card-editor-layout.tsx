"use client";

import Image from "next/image";
import { FormEvent } from "react";
import { Folder, ImagePlus, Languages } from "lucide-react";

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
  loading?: boolean;
  saving?: boolean;
  error?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  imageUrl?: string | null;
  meaningTitle: string;
  meaningBody: string;
  partOfSpeech: string;
  commonUse: string;
  showDictionary: boolean;
  submitLabel: string;
  targetLabel?: string;
  nativeLabel?: string;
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
  loading,
  saving,
  error,
  onSubmit,
  imageUrl,
  meaningTitle,
  meaningBody,
  partOfSpeech,
  commonUse,
  showDictionary,
  submitLabel,
  targetLabel = "English",
  nativeLabel = "Turkish",
}: CardEditorLayoutProps) {
  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-md space-y-4 px-4 pb-10">
      <div className="relative flex items-start justify-center pt-2">
        <span className="absolute left-0 top-2 text-[#C5CDD6]" aria-hidden>
          <Folder size={26} strokeWidth={1.5} />
        </span>
        <div className="relative flex h-[72px] w-[72px] items-center justify-center">
          {imageUrl ? (
            <div className="relative h-[60px] w-[60px] overflow-hidden rounded-xl bg-[#EEF2F6]">
              <Image src={imageUrl} alt="" fill sizes="60px" className="object-cover" />
            </div>
          ) : (
            <div className="flex h-[60px] w-[60px] items-center justify-center text-[#C5CDD6]">
              <ImagePlus size={34} strokeWidth={1.4} />
            </div>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#00AEEF] text-lg font-light leading-none text-white shadow">+</span>
        </div>
      </div>

      <label className="block">
        <span className="text-[12px] font-medium text-[#00AEEF]">{targetLabel}</span>
        <div className="mt-0.5 flex items-end gap-2 border-b-2 border-[#00AEEF] pb-2">
          <input
            required
            value={target}
            onChange={(event) => onTargetChange(event.target.value)}
            placeholder="seize"
            className="min-w-0 flex-1 bg-transparent text-[22px] font-semibold text-[#212121] outline-none placeholder:text-[#B0B8C1]"
          />
          <span className="mb-0.5 text-[#00AEEF]"><Languages size={20} /></span>
        </div>
      </label>

      {loading && (
        <p className="text-[13px] text-muted">
          <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-[#00AEEF]" />
          Preparing meaning and examples…
        </p>
      )}

      <label className="block">
        <span className="text-[12px] font-medium text-[#9AA3AD]">{nativeLabel}</span>
        <div className="mt-0.5 flex items-end gap-2 border-b border-[#D8DEE6] pb-2">
          <input
            value={translation}
            onChange={(event) => onTranslationChange(event.target.value)}
            placeholder={loading ? "…" : ""}
            className="min-w-0 flex-1 bg-transparent text-[20px] font-medium text-[#212121] outline-none"
          />
          <span className="mb-0.5 text-[#00AEEF]"><Languages size={20} /></span>
        </div>
      </label>

      <label className="block">
        <textarea
          value={example}
          onChange={(event) => onExampleChange(event.target.value)}
          placeholder="Example of usage (English)"
          rows={2}
          className="w-full resize-none border-0 border-b border-[#D8DEE6] bg-transparent pb-2 text-[15px] leading-6 text-[#333] outline-none placeholder:text-[#9AA3AD]"
        />
      </label>

      {exampleChips.length > 0 && (
        <div className="space-y-2">
          {exampleChips.map((chip) => {
            const selected = selectedExample === chip || example === chip;
            return (
              <button
                type="button"
                key={chip}
                onClick={() => onChooseExample(chip)}
                className={`block w-full rounded-[12px] border px-3.5 py-2.5 text-left text-[13px] leading-5 transition ${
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
        disabled={saving || loading}
        className="flex h-[52px] w-full items-center justify-center rounded-full bg-[#00AEEF] text-[15px] font-bold tracking-wide text-white shadow-md disabled:opacity-50"
      >
        {submitLabel}
      </button>

      {showDictionary && (
        <section className="rounded-[16px] bg-white px-4 py-4 shadow-soft">
          <div className="mb-2.5 flex items-start justify-between gap-2">
            <h2 className="text-[16px] font-bold leading-snug text-[#333]">{meaningTitle}</h2>
            <div className="flex shrink-0 gap-1 text-base" aria-hidden>
              <span>🇹🇷</span>
              <span>🇬🇧</span>
            </div>
          </div>
          <p className="text-[14px] leading-6 text-[#555]">{meaningBody}</p>
          <h3 className="mt-4 text-[15px] font-bold text-[#333]">Özellikler</h3>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-[14px] leading-6 text-[#555]">
            <li><span className="font-bold text-[#333]">Tür:</span> {partOfSpeech || "—"}</li>
            <li><span className="font-bold text-[#333]">Yaygın Kullanım:</span> {commonUse || "—"}</li>
          </ul>
        </section>
      )}
    </form>
  );
}
