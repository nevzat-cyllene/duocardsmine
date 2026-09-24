"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { useLanguage } from "@/components/language-provider";
import { cardImageUrl } from "@/lib/card-image";
import { t } from "@/lib/i18n";
import type { EnrichedWord } from "@/lib/ai/schemas";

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // No auto-update on typing — only when user taps the language icon
  async function lookup() {
    const value = form.target.trim();
    if (value.length < 2 || lookingUp) return;
    setLookingUp(true);
    setError("");
    try {
      const [translateRes, enrichRes] = await Promise.all([
        fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: value, from: targetLanguage || "en", to: nativeLanguage || "tr" }),
        }),
        fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: value }),
        }),
      ]);
      const translateData = await translateRes.json();
      const enrichData = await enrichRes.json();
      if (enrichRes.ok) {
        setEnriched(enrichData);
        setForm((current) => ({
          ...current,
          translation: enrichData.translation || translateData.translation || current.translation,
          definition: enrichData.definition || current.definition,
          example: enrichData.examples?.[0]?.english || current.example,
          example_translation: enrichData.examples?.[0]?.turkish || current.example_translation,
        }));
      } else if (translateData.translation) {
        setForm((current) => ({ ...current, translation: translateData.translation }));
      }
    } catch {
      setError(language === "tr" ? "Anlam alınamadı." : "Could not look up meaning.");
    } finally {
      setLookingUp(false);
    }
  }

  const usage = useMemo(() => splitUsage(card.usage_note), [card.usage_note]);
  const chips = useMemo(() => {
    const fromAi = enriched?.examples?.map((item) => item.english).filter(Boolean) || [];
    if (fromAi.length) return fromAi.slice(0, 3);
    return form.example ? [form.example] : [];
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
    const payload = {
      ...form,
      definition: enriched?.definition || form.definition,
      phonetic: enriched?.phonetic || undefined,
      image_url: cardImageUrl(form.target.trim()),
    };
    const response = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      setError(language === "tr" ? "Kart güncellenemedi." : "Card could not be updated.");
      setSaving(false);
      return;
    }
    router.push(`/cards/${card.id}`);
    router.refresh();
  }

  const titleWord = form.target.trim() || card.target;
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
      onExampleChange={(value) => setForm((current) => ({ ...current, example: value }))}
      onLookupTarget={() => void lookup()}
      onLookupNative={() => void lookup()}
      lookingUp={lookingUp}
      exampleChips={chips}
      selectedExample={form.example}
      onChooseExample={chooseExample}
      saving={saving}
      error={error}
      onSubmit={submit}
      imageUrl={form.target.trim() ? cardImageUrl(form.target.trim(), 256) : card.image_url}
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
      targetLabel={t(language, "english")}
      nativeLabel={t(language, "turkish")}
      examplePlaceholder={t(language, "examplePlaceholder")}
    />
  );
}
