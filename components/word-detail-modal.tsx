"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { useLanguage } from "@/components/language-provider";

export type WordDetail = {
  target: string;
  definition: string | null;
  translation: string | null;
  usageNote: string | null;
  synonyms: string[];
  examples: string[];
};

export type EnrichedPayload = {
  definition?: string;
  definitionTurkish?: string;
  usageNote?: string;
  usageNoteTurkish?: string;
  synonyms?: string[];
  examples?: Array<{ english?: string; turkish?: string }>;
  imageScene?: string;
  iconKey?: string;
  partOfSpeech?: string;
  translation?: string;
};

type DefLang = "tr" | "en";

function FlagThumb({ code }: { code: "tr" | "us" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/16x12/${code}.png`}
      width={16}
      height={12}
      alt=""
      className="rounded-[1px] object-cover"
      loading="lazy"
    />
  );
}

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
  const { language } = useLanguage();
  const [defLang, setDefLang] = useState<DefLang>(language === "tr" ? "tr" : "en");
  const [enriched, setEnriched] = useState<EnrichedPayload | null>(prefetched || null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !word?.target) {
      setEnriched(prefetched || null);
      return;
    }

    const hasPrefetch =
      Boolean(prefetched?.definition || prefetched?.definitionTurkish || prefetched?.examples?.length);
    setEnriched(prefetched || null);
    if (hasPrefetch) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: word.target }),
        });
        const data = (await response.json()) as EnrichedPayload;
        if (!cancelled && response.ok) setEnriched(data);
      } catch {
        /* keep card fields */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, word?.target, prefetched]);

  if (!open || !word) return null;

  const meaningTr =
    enriched?.definitionTurkish
    || enriched?.translation
    || word.translation
    || "";
  const meaningEn = enriched?.definition || word.definition || "";
  const meaning = defLang === "tr" ? (meaningTr || meaningEn) : (meaningEn || meaningTr);
  const pos = (enriched?.partOfSpeech || "").trim();

  const usage =
    defLang === "tr"
      ? enriched?.usageNoteTurkish || word.usageNote || enriched?.usageNote || ""
      : enriched?.usageNote || word.usageNote || enriched?.usageNoteTurkish || "";

  const synonyms = (enriched?.synonyms?.length ? enriched.synonyms : word.synonyms).filter(Boolean).slice(0, 8);

  const aiExamples = (enriched?.examples || [])
    .map((item) => ({
      english: (item.english || "").trim(),
      turkish: (item.turkish || "").trim(),
    }))
    .filter((item) => item.english);

  const examples =
    aiExamples.length > 0
      ? aiExamples
      : word.examples.filter(Boolean).map((english) => ({ english, turkish: "" }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Understanding ${word.target}`}
    >
      <div
        className="relative flex h-[min(78vh,620px)] w-full max-w-md flex-col overflow-hidden rounded-[14px] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-2.5 top-2.5 z-10 rounded-full p-1.5 text-[#9AA3AD] transition hover:bg-slate-100 hover:text-slate-600 active:scale-90"
        >
          <X size={20} strokeWidth={1.8} />
        </button>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-5">
          <div className="flex items-start justify-between gap-2 pr-8">
            <h2 className="text-[16px] font-medium leading-snug text-[#555]">
              Understanding &quot;{word.target}&quot;
            </h2>
            <div className="flex shrink-0 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setDefLang("tr")}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${defLang === "tr" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
              >
                <FlagThumb code="tr" />
                TR
              </button>
              <button
                type="button"
                onClick={() => setDefLang("en")}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${defLang === "en" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
              >
                <FlagThumb code="us" />
                US
              </button>
            </div>
          </div>

          {loading && !meaning ? (
            <p className="mt-6 text-[13px] text-[#9AA3AD]">{language === "tr" ? "AI açıklama hazırlanıyor…" : "Loading AI explanation…"}</p>
          ) : (
            <>
              <div className="mt-4 space-y-3 text-[13px] leading-5 text-[#555]">
                {pos ? (
                  <p>
                    <span className="font-bold text-[#444]">{language === "tr" ? "Yapı:" : "Structure:"}</span>{" "}
                    {pos}
                  </p>
                ) : null}
                <p>
                  <span className="font-bold text-[#444]">Meaning:</span>{" "}
                  {meaning || (language === "tr" ? "Anlam henüz hazır değil." : "Meaning not ready yet.")}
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

              <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">
                How to Use &quot;{word.target}&quot;
              </h3>
              <p className="mt-2 text-[13px] leading-5 text-[#555]">
                {usage || "—"}
              </p>

              <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">Examples of Usage</h3>
              <div className="mt-2.5 space-y-3">
                {examples.length > 0 ? (
                  examples.map((example) => (
                    <div key={example.english} className="flex items-start gap-2">
                      <SpeakButton text={example.english} size={16} className="mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="example-dotted text-[13px] leading-5 text-[#555]">{example.english}</p>
                        {defLang === "tr" && example.turkish ? (
                          <p className="mt-1 text-[12px] leading-4 text-[#9AA3AD]">{example.turkish}</p>
                        ) : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-[13px] text-[#B0B8C1]">—</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
