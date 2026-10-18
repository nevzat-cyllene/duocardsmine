"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { useCardImage } from "@/components/use-card-image";
import { useLanguage, type AppLanguage } from "@/components/language-provider";
import { GENERIC_CARD_IMAGE, isAiIllustration, isGenericCardImage, isJunkImage, isLongPhrase, resolveCardImage } from "@/lib/card-image";
import { isUsableDictionary, readClientDict, writeClientDict } from "@/lib/card-dictionary";
import { notifyCardUpdated } from "@/lib/learn-cache";
import { t } from "@/lib/i18n";
import { appLanguageLabel } from "@/lib/language-labels";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  part_of_speech: string | null;
  usage_note: string | null;
  synonyms: string[] | null;
  image_url: string | null;
};

function splitUsage(note: string | null) {
  if (!note) return { en: "", tr: "" };
  const parts = note.split("\n").map((line) => line.trim()).filter(Boolean);
  return { en: parts[0] || "", tr: parts[1] || parts[0] || "" };
}

function isRealImage(url: string | null | undefined) {
  if (!url || isGenericCardImage(url) || isJunkImage(url)) return false;
  return isAiIllustration(url) || /^https?:\/\//i.test(url);
}

export function EditCardForm({ card }: { card: Card }) {
  const router = useRouter();
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [form, setForm] = useState({
    target: card.target,
    translation: card.translation || "",
    definition: card.definition || "",
    example: card.example || "",
    example_translation: card.example_translation || "",
  });
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [examplesLoading, setExamplesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const enrichInFlight = useRef(false);
  const meaningHint =
    form.translation.trim()
    || enriched?.translation?.trim()
    || enriched?.definitionTurkish?.trim()
    || enriched?.definition?.trim()
    || card.definition
    || "";
  const previewImage = useCardImage(
    form.target.trim() || card.target,
    card.image_url,
    enriched?.imageScene,
    meaningHint,
  );

  async function enrichTarget(options: { fillTranslation: boolean; forExamples?: boolean }) {
    const value = form.target.trim();
    if (value.length < 2 || enrichInFlight.current) return;
    enrichInFlight.current = true;
    const native = nativeLanguage || "tr";
    const study = targetLanguage || "en";
    const cached = readClientDict(value, native, study);
    const hadInstant = Boolean(cached && isUsableDictionary(cached));
    if (hadInstant && cached) {
      const instant = normalizeEnrichedWord(cached, value);
      setEnriched(instant);
      if (options.fillTranslation && instant.translation) {
        setForm((current) => ({
          ...current,
          translation: instant.translation || current.translation,
        }));
      } else if (!options.fillTranslation && instant.translation) {
        setForm((current) => ({
          ...current,
          translation: current.translation || instant.translation,
        }));
      }
      setLookingUp(false);
      // Cache already has examples — no network spinner for chips.
      setExamplesLoading(Boolean(options.forExamples) && instant.examples.length === 0);
      if (options.forExamples && instant.examples.length >= 3) {
        enrichInFlight.current = false;
        setExamplesLoading(false);
        return;
      }
    } else {
      setLookingUp(Boolean(options.fillTranslation));
      setExamplesLoading(Boolean(options.forExamples) || !options.fillTranslation);
    }
    setError("");
    try {
      type TranslatePayload = { translation?: string };
      const translatePromise: Promise<TranslatePayload | null> = options.fillTranslation
        ? fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: value, from: study, to: native }),
          })
            .then((res) => res.json() as Promise<TranslatePayload>)
            .then((data) => {
              if (data?.translation) {
                setForm((current) => ({
                  ...current,
                  translation: data.translation || current.translation,
                }));
                setLookingUp(false);
              }
              return data;
            })
            .catch(() => null)
        : Promise.resolve(null);

      const enrichPromise = fetch("/api/ai/card-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: value,
          nativeLanguage: native,
          targetLanguage: study,
        }),
      }).then(async (enrichRes) => {
        const enrichData = await enrichRes.json();
        return { enrichRes, enrichData };
      });

      const [translateData, enrichResult] = await Promise.all([translatePromise, enrichPromise]);
      const { enrichRes, enrichData } = enrichResult;
      const gloss = translateData?.translation || "";
      if (enrichRes.ok) {
        setEnriched(enrichData);
        writeClientDict(value, native, study, enrichData);
        setForm((current) => ({
          ...current,
          translation: options.fillTranslation
            ? enrichData.translation || gloss || current.translation
            : current.translation || enrichData.translation || gloss || "",
          definition: enrichData.definition || current.definition,
        }));
      } else if (enrichRes.status === 429 || enrichData?.code === "ENRICH_BUSY") {
        if (!hadInstant && options.forExamples) setError(t(language, "examplesRetry"));
        if (options.fillTranslation && gloss) {
          setForm((current) => ({ ...current, translation: current.translation || gloss }));
        }
      } else if (options.fillTranslation && gloss) {
        setForm((current) => ({ ...current, translation: current.translation || gloss }));
      }
    } catch {
      if (!hadInstant && options.forExamples) setError(t(language, "examplesRetry"));
    } finally {
      enrichInFlight.current = false;
      setLookingUp(false);
      setExamplesLoading(false);
    }
  }

  function lookup() {
    void enrichTarget({ fillTranslation: true });
  }

  function requestExampleSuggestions() {
    void enrichTarget({ fillTranslation: false, forExamples: true });
  }

  function handleExampleChange(value: string) {
    const wasFilled = form.example.trim().length > 0;
    const nowEmpty = value.trim().length === 0;
    setForm((current) => ({
      ...current,
      example: value,
      example_translation: nowEmpty ? "" : current.example_translation,
    }));
    // Only fetch the 3 chips after the user clears the saved example (X or full delete).
    if (wasFilled && nowEmpty) {
      requestExampleSuggestions();
    }
  }

  // Paint from local dict cache only — never stampede /api/ai/card-enrich on edit open.
  useEffect(() => {
    const value = (card.target || "").trim();
    if (value.length < 2) return;
    const native = nativeLanguage || "tr";
    const study = targetLanguage || "en";
    const cached = readClientDict(value, native, study);
    if (cached && isUsableDictionary(cached)) {
      setEnriched(normalizeEnrichedWord(cached, value));
    }
  }, [card.id, card.target, nativeLanguage, targetLanguage]);

  const usage = useMemo(() => splitUsage(card.usage_note), [card.usage_note]);
  const chips = useMemo(() => {
    // While a saved example is still on the card, hide suggestion chips (no search UI).
    if (form.example.trim()) return [];
    const fromAi = enriched?.examples?.map((item) => item.english).filter(Boolean) || [];
    if (fromAi.length) return fromAi.slice(0, 3);
    return [];
  }, [enriched, form.example]);

  function chooseExample(english: string) {
    const match = enriched?.examples?.find((item) => item.english === english);
    setForm((current) => ({
      ...current,
      example: english,
      example_translation: match?.turkish || current.example_translation,
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const target = form.target.trim();
    let imageUrl = isRealImage(card.image_url) ? card.image_url : null;
    const imageMeaning =
      form.translation?.trim()
      || enriched?.translation?.trim()
      || enriched?.definitionTurkish?.trim()
      || enriched?.definition?.trim()
      || form.definition?.trim()
      || "";
    if ((!imageUrl || enriched?.imageScene || imageMeaning) && target && !isLongPhrase(target) && (enriched?.imageScene || imageMeaning)) {
      imageUrl = await resolveCardImage(target, enriched?.imageScene || undefined, imageMeaning || enriched?.definition);
      if (imageUrl === GENERIC_CARD_IMAGE) imageUrl = null;
    }
    if (isRealImage(previewImage)) imageUrl = previewImage;
    const payload = {
      ...form,
      definition: enriched?.definition || form.definition,
      phonetic: enriched?.phonetic || undefined,
      image_url: imageUrl || card.image_url || null,
    };
    const response = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      setError(t(language, "cardUpdateFailed"));
      setSaving(false);
      return;
    }
    notifyCardUpdated({
      id: card.id,
      target: payload.target.trim(),
      translation: payload.translation?.trim() || null,
      definition: payload.definition?.trim() || null,
      example: payload.example?.trim() || null,
      example_translation: payload.example_translation?.trim() || null,
      phonetic: typeof payload.phonetic === "string" ? payload.phonetic : undefined,
      image_url: payload.image_url ?? null,
      synonyms: enriched?.synonyms?.length ? enriched.synonyms : undefined,
      usage_note: enriched?.usageNote
        ? [enriched.usageNote, enriched.usageNoteTurkish].filter(Boolean).join("\n") || null
        : undefined,
    });
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      router.refresh();
    } else {
      router.replace("/");
    }
  }

  const meaningTr = enriched?.definitionTurkish || usage.tr || card.definition || "";
  const meaningEn = enriched?.definition || card.definition || usage.en || "";
  const part = enriched?.partOfSpeech || card.part_of_speech || "—";
  const commonUseTr = enriched?.usageNoteTurkish || usage.tr || "";
  const commonUseEn = enriched?.usageNote || usage.en || "";

  return (
    <CardEditorLayout
      target={form.target}
      translation={form.translation}
      example={form.example}
      onTargetChange={(value) => setForm((current) => ({ ...current, target: value }))}
      onTranslationChange={(value) => setForm((current) => ({ ...current, translation: value }))}
      onExampleChange={handleExampleChange}
      examplesLoading={examplesLoading && !form.example.trim()}
      onLookupTarget={() => void lookup()}
      onLookupNative={() => void lookup()}
      lookingUp={lookingUp}
      exampleChips={chips}
      selectedExample={form.example}
      onChooseExample={chooseExample}
      saving={saving}
      error={error}
      onSubmit={submit}
      imageUrl={form.target.trim() ? previewImage : card.image_url}
      iconKey={enriched?.iconKey || null}
      meaningHint={meaningHint}
      meaningTr={meaningTr}
      meaningEn={meaningEn}
      partOfSpeech={part}
      commonUseTr={commonUseTr || "—"}
      commonUseEn={commonUseEn || "—"}
      synonyms={enriched?.synonyms || (Array.isArray(card.synonyms) ? card.synonyms.map(String) : [])}
      dictionaryExamples={
        enriched?.examples?.length
          ? enriched.examples
          : form.example
            ? [{ english: form.example, turkish: form.example_translation || undefined }]
            : []
      }
      phonetic={enriched?.phonetic || ""}
      showDictionary={Boolean(enriched || card.definition || card.usage_note || form.example)}
      submitLabel={saving ? t(language, "saving") : t(language, "save")}
      targetLabel={appLanguageLabel(targetLanguage as AppLanguage, language)}
      nativeLabel={appLanguageLabel(nativeLanguage as AppLanguage, language)}
      examplePlaceholder={t(language, "examplePlaceholder")}
    />
  );
}
