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
import { t, type UiLanguage } from "@/lib/i18n";
import { isUiLanguage } from "@/lib/language-boot";
import { APP_LANGUAGE_LABELS, appLanguageLabel } from "@/lib/language-labels";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { prefetchSpeech, prefetchSpeechQueue } from "@/lib/speech";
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

  // Warm audio while reading — target in study lang; English example lines always EN neural.
  useEffect(() => {
    if (!open || !word?.target) return;
    const active = enriched || fromCard;
    const speechLang = appLangToSpeechLang(targetLanguage || "en", readLearnOptions().accent);
    void prefetchSpeech(word.target, { lang: speechLang });
    const examples = ((active?.examples || []).map((ex) => ex.english).filter(Boolean) as string[]).slice(0, 4);
    if (examples.length) void prefetchSpeechQueue(examples, { lang: speechLang });
  }, [open, word?.target, enriched, fromCard, targetLanguage]);

  if (!open || !word) return null;

  const speechLang = appLangToSpeechLang(targetLanguage || "en", readLearnOptions().accent);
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
  // Pane language drives dictionary chrome: TR pane → Turkish labels, EN → English.
  const paneLangRaw = pane === "native" ? nativeCode : studyCode;
  const dictLang: UiLanguage = isUiLanguage(paneLangRaw) ? paneLangRaw : language;
  const meaningTitle = t(dictLang, "meaningOfWord").replaceAll("{w}", word.target);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={meaningTitle}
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

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-7 pt-6">
          <div className="flex items-start justify-between gap-2 pr-8">
            <h2 className="text-[16px] font-medium leading-snug text-[#555]">
              {meaningTitle}
            </h2>
            <div className="flex shrink-0 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setPane("native")}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${pane === "native" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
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
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold leading-none transition ${pane === "study" ? "bg-[#E3F2FD] ring-2 ring-[#00AEEF]/40" : "opacity-55"}`}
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

          {showSpinner ? (
            <div className="mt-10 flex flex-col items-center gap-3 text-[#9AA3AD]">
              <LoaderCircle size={28} strokeWidth={1.8} className="animate-spin text-[#64B5F6]" />
              <p className="text-[13px]">{t(language, "dictionaryPreparing")}</p>
            </div>
          ) : error && !showBody ? (
            <div className="mt-8 space-y-3 text-center">
              <p className="text-[13px] text-[#D4656A]">{error}</p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#00AEEF] px-5 py-2 text-[13px] font-semibold text-white"
              >
                {t(language, "tryAgain")}
              </button>
            </div>
          ) : showBody ? (
            <>
              <div className="mt-4 space-y-3 text-[13px] leading-5 text-[#555]">
                {pos ? (
                  <p>
                    <span className="font-bold text-[#444]">{t(dictLang, "structure")}</span>{" "}
                    {pos}
                  </p>
                ) : null}
                <p>
                  <span className="font-bold text-[#444]">{t(dictLang, "meaningLabel")}</span>{" "}
                  {meaning}
                </p>
                {pane === "study" ? (
                  <div>
                    <p className="font-bold text-[#444]">{t(dictLang, "synonymsLabel")}</p>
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
                ) : null}
              </div>

              <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">
                {t(dictLang, "howToUseWord").replaceAll("{w}", word.target)}
              </h3>
              <p className="mt-2 text-[13px] leading-5 text-[#555]">
                {usage || "—"}
              </p>

              <h3 className="mt-5 text-[15px] font-medium leading-snug text-[#555]">
                {t(dictLang, "examplesLabel")}
              </h3>
              <div className="mt-2.5 space-y-3">
                {examples.length > 0 ? (
                  examples.map((example) => (
                    <div key={example.english} className="speak-prose">
                      <SpeakButton text={example.english} size={18} lang={speechLang} />
                      <div className="min-w-0 flex-1">
                        <p className="speak-prose-text example-dotted text-[13px] leading-5 text-[#555]">{example.english}</p>
                        {pane === "native" && example.turkish ? (
                          <p className="prose-sentence mt-1 text-[12px] leading-4 text-[#9AA3AD]">{example.turkish}</p>
                        ) : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-[13px] text-[#B0B8C1]">—</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E8EDF2] bg-[#FAFBFC] px-4 py-3 text-[13px] font-medium text-[#4B5563] transition hover:bg-[#F3F5F7] active:scale-[0.99]"
              >
                <Flag size={15} strokeWidth={1.8} className="text-[#9AA3AD]" />
                {t(language, "reportWord")}
              </button>
            </>
          ) : (
            <div className="mt-8 space-y-3 text-center">
              <p className="text-[13px] text-[#9AA3AD]">
                {t(language, "dictionaryIncomplete")}
              </p>
              <button
                type="button"
                onClick={() => setReloadToken((n) => n + 1)}
                className="rounded-full bg-[#00AEEF] px-5 py-2 text-[13px] font-semibold text-white"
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
