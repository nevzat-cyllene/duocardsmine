"use client";

import { X } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";

export type WordDetail = {
  target: string;
  definition: string | null;
  usageNote: string | null;
  synonyms: string[];
  examples: string[];
};

export type EnrichedPayload = {
  definition?: string;
  usageNote?: string;
  synonyms?: string[];
  examples?: Array<{ english?: string }>;
  imageScene?: string;
};

export function WordDetailModal({
  open,
  onClose,
  word,
  prefetched,
}: {
  open: boolean;
  onClose: () => void;
  word: WordDetail | null;
  prefetched?: EnrichedPayload | null;
}) {
  if (!open || !word) return null;

  const meaning = prefetched?.definition || word.definition || "Meaning is not available for this card yet.";
  const usage = prefetched?.usageNote
    || word.usageNote
    || `You can use “${word.target}” in everyday conversation when the meaning matches the context above.`;
  const synonyms = (prefetched?.synonyms?.length ? prefetched.synonyms : word.synonyms).filter(Boolean).slice(0, 8);
  const examples = (
    prefetched?.examples?.map((item) => item.english || "").filter(Boolean).length
      ? (prefetched?.examples || []).map((item) => item.english || "").filter(Boolean)
      : word.examples
  ).slice(0, 3);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Understanding ${word.target}`}>
      <div
        className="relative flex h-[min(78vh,620px)] w-full max-w-md flex-col overflow-hidden rounded-[14px] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-2.5 top-2.5 z-10 rounded-full p-1.5 text-[#9AA3AD] transition active:scale-90 hover:bg-slate-100 hover:text-slate-600">
          <X size={20} strokeWidth={1.8} />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-5">
          <h2 className="pr-8 text-[16px] font-medium leading-snug text-[#555]">Understanding &quot;{word.target}&quot;</h2>

          <div className="mt-4 space-y-3 text-[13px] leading-5 text-[#555]">
            <p>
              <span className="font-bold text-[#444]">Meaning:</span> {meaning}
            </p>
            <div>
              <p className="font-bold text-[#444]">Synonyms:</p>
              {synonyms.length > 0 ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {synonyms.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#B0B8C1]">—</p>
              )}
            </div>
          </div>

          <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">How to Use &quot;{word.target}&quot;</h3>
          <p className="mt-2 text-[13px] leading-5 text-[#555]">{usage}</p>

          <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">Examples of Usage</h3>
          <div className="mt-2.5 space-y-3">
            {examples.length > 0 ? (
              examples.map((example) => (
                <div key={example} className="flex items-start gap-2">
                  <SpeakButton text={example} size={16} className="mt-0.5 shrink-0" />
                  <p className="example-dotted min-w-0 text-[13px] leading-5 text-[#555]">{example}</p>
                </div>
              ))
            ) : (
              <p className="text-[13px] text-[#B0B8C1]">—</p>
            )}
          </div>

          <p className="mt-7 text-center text-[11px] leading-4 text-[#B0B8C1]">
            This is AI generated grammar. If you see a mistake:{" "}
            <button type="button" className="text-[#64B5F6] underline-offset-2 hover:underline">
              Report poor quality
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
