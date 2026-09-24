"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CardEditorLayout } from "@/components/card-editor-layout";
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
  const [form, setForm] = useState({
    target: card.target,
    translation: card.translation || "",
    definition: card.definition || "",
    example: card.example || "",
    example_translation: card.example_translation || "",
  });
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = form.target.trim();
    if (value.length < 2) return;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: value }),
        });
        const data = await response.json();
        if (response.ok) setEnriched(data);
      } catch {
        /* keep saved card data */
      } finally {
        setLoading(false);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form.target]);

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
    };
    const response = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      setError("Kart güncellenemedi.");
      setSaving(false);
      return;
    }
    router.push(`/cards/${card.id}`);
    router.refresh();
  }

  const titleWord = form.target.trim() || card.target;
  const meaningTr = enriched?.definitionTurkish || card.definition || usage.tr || `${titleWord} kelimesinin anlamı henüz eklenmedi.`;
  const part = enriched?.partOfSpeech || card.part_of_speech || "—";
  const commonUse = enriched?.usageNoteTurkish || usage.tr || usage.en || enriched?.usageNote || "—";

  return (
    <CardEditorLayout
      target={form.target}
      translation={form.translation}
      example={form.example}
      onTargetChange={(value) => setForm((current) => ({ ...current, target: value }))}
      onTranslationChange={(value) => setForm((current) => ({ ...current, translation: value }))}
      onExampleChange={(value) => setForm((current) => ({ ...current, example: value }))}
      exampleChips={chips}
      selectedExample={form.example}
      onChooseExample={chooseExample}
      loading={loading}
      saving={saving}
      error={error}
      onSubmit={submit}
      imageUrl={card.image_url}
      meaningTitle={`"${titleWord}" Kelimesinin Anlamı ve Kullanımı`}
      meaningBody={meaningTr}
      partOfSpeech={part}
      commonUse={commonUse}
      showDictionary
      submitLabel={saving ? "SAVING…" : "SAVE"}
    />
  );
}
