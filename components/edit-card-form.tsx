"use client";

import { readCardContent, writeCardContent } from "@/lib/card-content";
import { clearPracticeCache } from "@/lib/practice-cache";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { useCardImage } from "@/components/use-card-image";
import { useLanguage, type AppLanguage } from "@/components/language-provider";
import { GENERIC_CARD_IMAGE, isAiIllustration, isGenericCardImage, isJunkImage, isLongPhrase, resolveCardImage } from "@/lib/card-image";
import { notifyCardUpdated } from "@/lib/learn-cache";
import { t } from "@/lib/i18n";
import { appLanguageLabel } from "@/lib/language-labels";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import { useCardTranslation } from "@/components/use-card-translation";
import { useCardDictionary } from "@/components/use-card-dictionary";

type Card = {
  notes?: string | null;
  study_language?: string | null;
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
  const study = card.study_language || targetLanguage || "en";
  const native = nativeLanguage || "tr";
  const translationState = useCardTranslation(study, native, { target: card.target, translation: card.translation || "" });
  const { target, translation, lookingUp, controller } = translationState;
  const [fields, setForm] = useState({
    definition: card.definition || "",
    example: card.example || "",
    example_translation: card.example_translation || "",
  });
  const form = { ...fields, target, translation };
  const [examplesRequested, setExamplesRequested] = useState(false);
  const initialDictionary = useMemo<EnrichedWord | null>(() => {
    if (target !== card.target) return null;
    const stored = readCardContent(card.notes, card.target);
    if (stored?.nativeLanguage !== native) return null;
    return normalizeEnrichedWord({ ...stored, definition: card.definition || "" }, card.target);
  }, [target, card.target, card.notes, card.definition, native]);
  const { enriched, examplesLoading } = useCardDictionary(target, native, study,
    Boolean(translation.trim()) && (translationState.revision > 0 || examplesRequested), translationState.enriched || initialDictionary);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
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

  function requestExampleSuggestions() {
    setExamplesRequested(true);
  }

  function handleExampleChange(value: string) {
    const wasFilled = form.example.trim().length > 0;
    const nowEmpty = value.trim().length === 0;
    setForm((current) => ({
      ...current,
      example: value,
      example_translation: "",
    }));
    // Only fetch the 3 chips after the user clears the saved example (X or full delete).
    if (wasFilled && nowEmpty) {
      requestExampleSuggestions();
    }
  }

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
      example_translation: match?.turkish || "",
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lookingUp || saving || !form.target.trim() || !translation.trim()) return;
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
    const english = (card.study_language || targetLanguage || "en") === "en";
    const stored = readCardContent(card.notes, target);
    let exampleTranslation = form.example_translation;
    if (english && form.example.trim() && !exampleTranslation.trim()) {
      try {
        const res = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: form.example, from: "en", to: nativeLanguage || "tr" }), signal: AbortSignal.timeout(55000) });
        const data = await res.json();
        if (!res.ok || !data.translation) throw new Error();
        exampleTranslation = data.translation;
      } catch { setSaving(false); setError(t(language, "cardUpdateFailed")); return; }
    }
    const notes = english ? writeCardContent(card.notes, { target, nativeLanguage: nativeLanguage || "tr", definitionTurkish: enriched?.definitionTurkish || stored?.definitionTurkish || "", examples: enriched?.examples || stored?.examples || [] }) : card.notes;
    const payload = {
      ...form,
      notes,
      example_translation: exampleTranslation,
      definition: enriched?.definition || form.definition,
      phonetic: enriched?.phonetic || undefined,
      image_url: imageUrl || card.image_url || null,
    };
    let response: Response;
    try {
      response = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      });
    } catch { setSaving(false); setError(t(language, "cardUpdateFailed")); return; }
    if (!response.ok) {
      setError(t(language, "cardUpdateFailed"));
      setSaving(false);
      return;
    }
    clearPracticeCache();
    notifyCardUpdated({
      id: card.id,
      notes,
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

  const meaningTr = enriched?.definitionTurkish || ((targetLanguage || "en") === "en" ? form.translation : usage.tr || card.definition || "");
  const meaningEn = enriched?.definition || card.definition || usage.en || "";
  const part = enriched?.partOfSpeech || card.part_of_speech || "—";
  const commonUseTr = enriched?.usageNoteTurkish || usage.tr || "";
  const commonUseEn = enriched?.usageNote || usage.en || "";

  return (
    <CardEditorLayout
      target={form.target}
      translation={form.translation}
      example={form.example}
      onTargetChange={(value) => {
        controller.changeTarget(value);
        setForm({ definition: "", example: "", example_translation: "" });
        setError("");
      }}
      onTranslationChange={(value) => controller.changeTranslation(value)}
      onExampleChange={handleExampleChange}
      examplesLoading={examplesLoading && !form.example.trim()}
      onLookupTarget={() => void controller.lookup()}
      onLookupNative={() => void controller.lookup()}
      lookingUp={lookingUp}
      exampleChips={chips}
      selectedExample={form.example}
      onChooseExample={chooseExample}
      saving={saving}
      saveDisabled={lookingUp || !form.target.trim() || !form.translation.trim()}
      error={error || (translationState.error ? t(language, translationState.error) : "")}
      translationNotice={translationState.notice ? t(language, translationState.notice) : ""}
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
      targetLabel={appLanguageLabel(study as AppLanguage, language)}
      nativeLabel={appLanguageLabel(nativeLanguage as AppLanguage, language)}
      examplePlaceholder={t(language, "examplePlaceholder")}
    />
  );
}
