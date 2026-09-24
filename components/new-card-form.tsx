"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { CardEditorLayout } from "@/components/card-editor-layout";
import type { EnrichedWord } from "@/lib/ai/schemas";

function normalize(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " ");
}

export function NewCardForm() {
  const router = useRouter();
  const { language } = useLanguage();
  const tr = language === "tr";
  const [target, setTarget] = useState("");
  const [translation, setTranslation] = useState("");
  const translationEdited = useRef(false);
  const [sentence, setSentence] = useState("");
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [selectedExample, setSelectedExample] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      setEnriched(null);
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: value }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "AI yanıt vermedi.");
        setEnriched(data);
        setSelectedExample(0);
        setSentence(data.examples?.[0]?.english || "");
        if (!translationEdited.current) setTranslation(data.translation || "");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "AI yanıt vermedi.");
      } finally {
        setLoading(false);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [target]);

  function chooseExample(english: string) {
    const index = enriched?.examples.findIndex((item) => item.english === english) ?? 0;
    setSelectedExample(Math.max(0, index));
    setSentence(english);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(tr ? "Kart eklemek için giriş yapmalısın." : "Sign in before adding a card.");
      const normalizedTarget = normalize(target);
      const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle();
      if (existing) throw new Error(tr ? "Bu kelime zaten kartlarında bulunuyor." : "This word is already in your cards.");
      const match = enriched?.examples[selectedExample];
      const exampleTranslation = match?.english === sentence ? match.turkish : null;
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target.trim()}, simple language learning flashcard visual, no text, soft blue background`)}`;
      const cardPayload = {
        user_id: user.id,
        target: target.trim(),
        normalized_target: normalizedTarget,
        translation: translation.trim() || null,
        definition: enriched?.definition || null,
        example: sentence.trim() || null,
        example_translation: exampleTranslation,
        part_of_speech: enriched?.partOfSpeech || null,
        phonetic: enriched?.phonetic || null,
        synonyms: enriched?.synonyms || [],
        collocations: enriched?.collocations || [],
        usage_note: `${enriched?.usageNote || ""}\n${enriched?.usageNoteTurkish || ""}`.trim() || null,
        cefr_level: enriched?.cefrLevel || null,
        image_url: imageUrl,
      };
      let { data: card, error: cardError } = await supabase.from("cards").insert(cardPayload).select("id").single();
      if (cardError && /image_url|schema cache|column/i.test(cardError.message)) {
        const legacyPayload = Object.fromEntries(Object.entries(cardPayload).filter(([key]) => key !== "image_url"));
        const legacyInsert = await supabase.from("cards").insert(legacyPayload).select("id").single();
        card = legacyInsert.data;
        cardError = legacyInsert.error;
      }
      if (cardError || !card) throw cardError ?? new Error(tr ? "Kart oluşturulamadı." : "Card could not be created.");
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: user.id, state: "NEW", review_box: 0 });
      if (progressError) {
        await supabase.from("cards").delete().eq("id", card.id);
        throw progressError;
      }
      router.push("/learn");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı.");
    } finally {
      setSaving(false);
    }
  }

  const titleWord = target.trim() || "…";
  const chips = enriched?.examples?.map((item) => item.english).filter(Boolean).slice(0, 3) || [];

  return (
    <CardEditorLayout
      target={target}
      translation={translation}
      example={sentence}
      onTargetChange={setTarget}
      onTranslationChange={(value) => { translationEdited.current = true; setTranslation(value); }}
      onExampleChange={setSentence}
      exampleChips={chips}
      selectedExample={chips[selectedExample]}
      onChooseExample={chooseExample}
      loading={loading}
      saving={saving}
      error={error}
      onSubmit={submit}
      meaningTitle={`"${titleWord}" Kelimesinin Anlamı ve Kullanımı`}
      meaningBody={enriched?.definitionTurkish || enriched?.definition || ""}
      partOfSpeech={enriched?.partOfSpeech || "—"}
      commonUse={enriched?.usageNoteTurkish || enriched?.usageNote || "—"}
      showDictionary={Boolean(enriched)}
      submitLabel={saving ? (tr ? "KAYDEDİLİYOR…" : "SAVING…") : "SAVE"}
    />
  );
}
