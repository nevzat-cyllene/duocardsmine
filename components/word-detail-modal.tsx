"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, X } from "lucide-react";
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

function isQualityEnrich(data: EnrichedPayload | null | undefined) {
  if (!data) return false;
  const defTr = (data.definitionTurkish || "").trim();
  const defEn = (data.definition || "").trim();
  const examples = data.examples || [];
  return (
    (defTr.length >= 15 || defEn.length >= 15)
    && examples.length >= 2
    && examples.some((ex) => (ex.english || "").trim().length >= 8)
  );
}

export function WordDetailModal({
  open,
  onClose,
  word,
  prefetched,
  onEnriched,
}: {
  open: boolean;
  onClose: () => void;
  word: WordDetail | null;
  prefetched?: EnrichedPayload | null;
  onEnriched?: (target: string, data: EnrichedPayload) => void;
}) {
  const { language } = useLanguage();
  const [defLang, setDefLang] = useState<DefLang>(language === "tr" ? "tr" : "en");
  const [enriched, setEnriched] = useState<EnrichedPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!open || !word?.target) {
      setEnriched(null);
      setLoading(false);
      setError("");
      return;
    }

    const qualityPrefetch = isQualityEnrich(prefetched) ? prefetched! : null;
    if (qualityPrefetch && reloadToken === 0) {
      setEnriched(qualityPrefetch);
      setLoading(false);
      setError("");
      return;
    }

    let cancelled = false;
    setEnriched(qualityPrefetch);
    setLoading(true);
    setError("");

    void (async () => {
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: word.target, force: reloadToken > 0 }),
        });
        const data = (await response.json()) as EnrichedPayload & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error || (language === "tr" ? "Sözlük yüklenemedi." : "Dictionary failed."));
          return;
        }
        setEnriched(data);
        onEnriched?.(word.target, data);
      } catch {
        if (!cancelled) {
          setError(language === "tr" ? "Bağlantı hatası. Tekrar dene." : "Network error. Try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Only re-run when opening a word / retry — not on every parent prefetched identity churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, word?.target, reloadToken]);

  if (!open || !word) return null;

  const quality = isQualityEnrich(enriched);
  const meaningTr = (enriched?.definitionTurkish || "").trim();
  const meaningEn = (enriched?.definition || "").trim();
  // Never fall back to the card's rough gloss list while AI is the source of truth.
  const meaning = defLang === "tr"
    ? (meaningTr || meaningEn)
    : (meaningEn || meaningTr);
  const pos = (enriched?.partOfSpeech || "").trim();

  const usage =
    defLang === "tr"
      ? enriched?.usageNoteTurkish || enriched?.usageNote || ""
      : enriched?.usageNote || enriched?.usageNoteTurkish || "";

  const synonyms = (enriched?.synonyms || []).map(String).filter(Boolean).slice(0, 8);

  const examples = (enriched?.examples || [])
    .map((item) => ({
      english: (item.english || "").trim(),
      turkish: (item.turkish || "").trim(),
    }))
    .filter((item) => item.english);

  const showBody = quality && !loading;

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

          {loading ? (
            <div className="mt-10 flex flex-col items-center gap-3 text-[#9AA3AD]">
              <LoaderCircle size={28} strokeWidth={1.8} className="animate-spin text-[#64B5F6]" />
              <p className="text-[13px]">
                {language === "tr" ? "Sözlük hazırlanıyor…" : "Preparing dictionary…"}
              </p>
            </div>
          ) : error && !showBody ? (
            <div className="mt-8 space-y-3 text-center">
              <p className="text-[13px] text-[#D4656A]">{error}</p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#00AEEF] px-5 py-2 text-[13px] font-semibold text-white"
              >
                {language === "tr" ? "Tekrar dene" : "Try again"}
              </button>
            </div>
          ) : showBody ? (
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
                  {meaning}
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
                    <div key={example.english} className="flex items-center gap-2">
                      <SpeakButton text={example.english} size={16} className="shrink-0 self-center" />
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
          ) : (
            <div className="mt-8 space-y-3 text-center">
              <p className="text-[13px] text-[#9AA3AD]">
                {language === "tr" ? "Tam sözlük girişi alınamadı." : "Full dictionary entry was not ready."}
              </p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#00AEEF] px-5 py-2 text-[13px] font-semibold text-white"
              >
                {language === "tr" ? "Tekrar dene" : "Try again"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
