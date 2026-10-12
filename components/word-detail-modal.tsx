"use client";

import { useEffect, useMemo, useState } from "react";
import { Flag, LoaderCircle, X } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { LanguageFlag } from "@/components/language-flag";
import { SupportSheet } from "@/components/support-sheet";
import { useLanguage, type AppLanguage } from "@/components/language-provider";
import {
  enrichFromWordDetail,
  isUsableDictionary,
  readClientDict,
  writeClientDict,
  type EnrichedPayload,
  type WordDetail,
} from "@/lib/card-dictionary";
import { t } from "@/lib/i18n";
import { APP_LANGUAGE_LABELS, appLanguageLabel } from "@/lib/language-labels";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { prefetchSpeechQueue } from "@/lib/speech";
import { readLearnOptions } from "@/lib/learn-options";

export type { EnrichedPayload, WordDetail };

type DefPane = "native" | "study";

const KU_MARK = /[êîûçşÊÎÛÇŞ]|\b(ez|tu|ew|em|hûn|di|ji|bi|û|ye|yê|ya)\b/i;

function looksLikeKurmanji(text: string) {
  return KU_MARK.test(text.trim());
}

function isRichEnrich(data: EnrichedPayload | null | undefined, headword = "") {
  if (!data) return false;
  const defTr = (data.definitionTurkish || "").trim();
  const defEn = (data.definition || "").trim();
  const examples = data.examples || [];
  const head = headword.trim().toLocaleLowerCase("tr-TR");
  const gloss = (data.translation || "").trim();
  const glossOk =
    !head
    || !gloss
    || examples.every((ex) => !(ex.turkish || "").toLocaleLowerCase("tr-TR").includes(head));
  return (
    (defTr.length >= 15 || defEn.length >= 15)
    && examples.length >= 2
    && examples.some((ex) => (ex.english || "").trim().length >= 28)
    && glossOk
  );
}

function pickBest(
  headword: string,
  ...candidates: Array<EnrichedPayload | null | undefined>
): EnrichedPayload | null {
  for (const item of candidates) {
    if (isRichEnrich(item, headword)) return item!;
  }
  for (const item of candidates) {
    if (isUsableDictionary(item)) return item!;
  }
  return null;
}

/** Native pane must never show study-language prose as a “fallback”. */
function nativeMeaningText(
  active: EnrichedPayload | null | undefined,
  word: WordDetail,
  nativeCode: AppLanguage,
  studyCode: AppLanguage,
) {
  const gloss = (active?.translation || word.translation || "").trim();
  const defNative = (active?.definitionTurkish || "").trim();
  if (defNative) {
    // Study=KU + Native=TR: reject Kurmanji leaking into the TR field.
    if (studyCode === "ku" && nativeCode !== "ku" && looksLikeKurmanji(defNative)) {
      return gloss || "—";
    }
    return defNative;
  }
  return gloss || "—";
}

function studyMeaningText(active: EnrichedPayload | null | undefined, word: WordDetail) {
  const defStudy = (active?.definition || "").trim();
  if (defStudy) return defStudy;
  return (word.definition || "").trim() || "—";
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
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [pane, setPane] = useState<DefPane>("native");
  const nativeCode = (nativeLanguage || "tr") as AppLanguage;
  const studyCode = (targetLanguage || "en") as AppLanguage;
  const [enriched, setEnriched] = useState<EnrichedPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [supportOpen, setSupportOpen] = useState(false);

  const fromCard = useMemo(
    () => (word ? enrichFromWordDetail(word) : null),
    [word],
  );

  useEffect(() => {
    if (!open) setSupportOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open || !word?.target) {
      setEnriched(null);
      setLoading(false);
      setError("");
      return;
    }

    const native = nativeLanguage || "tr";
    const study = targetLanguage || "en";
    const cached = readClientDict(word.target, native, study);
    const instant = pickBest(word.target, prefetched, cached, fromCard);

    // Always paint saved card / cache first — never make the learner wait on Groq.
    setEnriched(instant);
    setError("");
    setLoading(false);

    const needsUpgrade = !isRichEnrich(instant, word.target) || reloadToken > 0;
    if (!needsUpgrade) return;

    let cancelled = false;
    // Soft background upgrade only; UI already has content when possible.
    if (!instant) setLoading(true);

    void (async () => {
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: word.target,
            force: reloadToken > 0,
            nativeLanguage: native,
            targetLanguage: study,
          }),
        });
        const data = (await response.json()) as EnrichedPayload & { error?: string; code?: string };
        if (cancelled) return;
        if (!response.ok) {
          if (!instant) {
            if (data.code === "QUOTA_EXCEEDED" || response.status === 402) {
              window.dispatchEvent(new CustomEvent("duocards:quota-exceeded"));
              setError("");
            } else {
              setError(data.error || t(language, "dictionaryFailed"));
            }
          }
          return;
        }
        if (isUsableDictionary(data)) {
          setEnriched(data);
          writeClientDict(word.target, native, study, data);
          onEnriched?.(word.target, data);
        }
      } catch {
        if (!cancelled && !instant) setError(t(language, "networkRetry"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, word?.target, reloadToken]);

  // Warm KU/TR neural audio while the learner reads — first tap should not wait on synth.
  useEffect(() => {
    if (!open || !word?.target) return;
    const active = enriched || fromCard;
    const lines = [
      word.target,
      ...((active?.examples || []).map((ex) => ex.english).filter(Boolean) as string[]),
    ];
    const speechLang = appLangToSpeechLang(targetLanguage || "en", readLearnOptions().accent);
    void prefetchSpeechQueue(lines.slice(0, 5), { lang: speechLang });
  }, [open, word?.target, enriched, fromCard, targetLanguage]);

  if (!open || !word) return null;

  const usable = isUsableDictionary(enriched) || isUsableDictionary(fromCard);
  const active = enriched || fromCard;
  const meaning =
    pane === "native"
      ? nativeMeaningText(active, word, nativeCode, studyCode)
      : studyMeaningText(active, word);
  const pos = (active?.partOfSpeech || word.partOfSpeech || "").trim();

  const usage =
    pane === "native"
      ? (() => {
          const note = (active?.usageNoteTurkish || word.usageNoteTurkish || "").trim();
          if (note && !(studyCode === "ku" && nativeCode !== "ku" && looksLikeKurmanji(note))) {
            return note;
          }
          return "";
        })()
      : (active?.usageNote || word.usageNote || "").trim();

  // Synonyms are always in the study language — only show on study pane.
  const synonyms =
    pane === "study"
      ? (active?.synonyms || word.synonyms || []).map(String).filter(Boolean).slice(0, 8)
      : [];

  const examples = (active?.examples || [])
    .map((item) => ({
      english: (item.english || "").trim(),
      turkish: (item.turkish || "").trim(),
    }))
    .filter((item) => item.english);

  const showBody = usable && !loading;
  const showSpinner = loading && !usable;
  const reportDefinition = pane === "native" ? meaning : meaning;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1220]/48 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:items-center sm:px-6 sm:py-10"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${t(language, "dictionaryEyebrow")} ${word.target}`}
    >
      <div
        className="relative flex max-h-[min(86vh,720px)] w-full max-w-[420px] flex-col overflow-hidden rounded-[28px] bg-[#F5F7FA] shadow-[0_28px_80px_rgba(11,18,32,0.28)] ring-1 ring-black/5"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="relative shrink-0 border-b border-[#E6EBF0] bg-white/90 px-6 pb-5 pt-6 backdrop-blur-sm sm:px-8 sm:pb-6 sm:pt-7">
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full bg-[#F3F5F7] p-2 text-[#7B8490] transition hover:bg-[#E8ECF0] hover:text-[#1A2332] active:scale-95 sm:right-5 sm:top-5"
          >
            <X size={18} strokeWidth={1.8} />
          </button>

          <p className="pr-12 text-[11px] font-semibold tracking-[0.18em] text-[#1565C0]">
            {t(language, "dictionaryEyebrow")}
          </p>
          <div className="mt-3 flex items-start justify-between gap-4 pr-10">
            <div className="min-w-0">
              <h2 className="text-[26px] font-semibold tracking-tight text-[#1A2332] sm:text-[28px]">
                {word.target}
              </h2>
              {pos ? (
                <p className="mt-1.5 text-[13px] font-medium capitalize text-[#8A929C]">
                  {pos}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-1.5 rounded-full bg-[#F0F3F7] p-1">
              <button
                type="button"
                onClick={() => setPane("native")}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-bold leading-none transition ${
                  pane === "native"
                    ? "bg-white text-[#1A2332] shadow-sm ring-1 ring-[#DCE3EA]"
                    : "text-[#8A929C]"
                }`}
              >
                <LanguageFlag
                  flag={APP_LANGUAGE_LABELS[nativeCode]?.flag || "🏳️"}
                  alt={appLanguageLabel(nativeCode, language)}
                  size={12}
                />
                {nativeCode.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setPane("study")}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-bold leading-none transition ${
                  pane === "study"
                    ? "bg-white text-[#1A2332] shadow-sm ring-1 ring-[#DCE3EA]"
                    : "text-[#8A929C]"
                }`}
              >
                <LanguageFlag
                  flag={APP_LANGUAGE_LABELS[studyCode]?.flag || "🏳️"}
                  alt={appLanguageLabel(studyCode, language)}
                  size={12}
                />
                {studyCode.toUpperCase()}
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6 sm:px-8 sm:py-7">
          {showSpinner ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-[#9AA3AD]">
              <LoaderCircle size={28} strokeWidth={1.8} className="animate-spin text-[#64B5F6]" />
              <p className="text-[13px]">{t(language, "dictionaryPreparing")}</p>
            </div>
          ) : error && !showBody ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-4 text-center">
              <p className="max-w-xs text-[14px] leading-6 text-[#D4656A]">{error}</p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#1A2332] px-6 py-2.5 text-[13px] font-semibold text-white"
              >
                {t(language, "tryAgain")}
              </button>
            </div>
          ) : showBody ? (
            <div className="space-y-5">
              <section className="rounded-[22px] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-[#E8EDF2] sm:px-6 sm:py-6">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9AA3AD]">
                  {t(language, "meaningLabel")}
                </p>
                <p className="mt-2.5 text-[15px] leading-7 text-[#2A3340]">{meaning}</p>
                {pane === "study" ? (
                  <div className="mt-5 border-t border-[#EEF1F4] pt-4">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9AA3AD]">
                      {t(language, "synonymsLabel")}
                    </p>
                    {synonyms.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {synonyms.map((item) => (
                          <span
                            key={item}
                            className="rounded-full bg-[#F5F7FA] px-3 py-1 text-[12px] font-medium text-[#4B5563]"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-[13px] text-[#B0B8C1]">—</p>
                    )}
                  </div>
                ) : null}
              </section>

              <section className="rounded-[22px] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-[#E8EDF2] sm:px-6 sm:py-6">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9AA3AD]">
                  {t(language, "howToUseLabel")}
                </p>
                <p className="mt-2.5 text-[14px] leading-7 text-[#2A3340]">
                  {usage || "—"}
                </p>
              </section>

              <section className="rounded-[22px] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-[#E8EDF2] sm:px-6 sm:py-6">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9AA3AD]">
                  {t(language, "examplesLabel")}
                </p>
                <div className="mt-4 space-y-4">
                  {examples.length > 0 ? (
                    examples.map((example) => (
                      <div
                        key={example.english}
                        className="speak-prose rounded-[16px] bg-[#F8FAFC] px-3.5 py-3.5"
                      >
                        <SpeakButton text={example.english} size={16} />
                        <div className="min-w-0 flex-1">
                          <p className="speak-prose-text text-[14px] leading-6 text-[#2A3340]">
                            {example.english}
                          </p>
                          {pane === "native" && example.turkish ? (
                            <p className="prose-sentence mt-1.5 text-[12.5px] leading-5 text-[#8A929C]">
                              {example.turkish}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-[13px] text-[#B0B8C1]">—</p>
                  )}
                </div>
              </section>

              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-[18px] border border-[#E2E8F0] bg-white/80 px-4 py-3.5 text-[13px] font-medium text-[#5C6570] transition hover:bg-white active:scale-[0.99]"
              >
                <Flag size={15} strokeWidth={1.8} className="text-[#9AA3AD]" />
                {t(language, "reportWord")}
              </button>
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-4 text-center">
              <p className="max-w-xs text-[14px] leading-6 text-[#9AA3AD]">
                {t(language, "dictionaryIncomplete")}
              </p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#1A2332] px-6 py-2.5 text-[13px] font-semibold text-white"
              >
                {t(language, "tryAgain")}
              </button>
            </div>
          )}
        </div>
      </div>

      <SupportSheet
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        defaultKind="wrong_definition"
        word={word.target}
        definition={reportDefinition}
      />
    </div>
  );
}
