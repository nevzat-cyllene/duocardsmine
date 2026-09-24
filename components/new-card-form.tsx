"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { cardImageUrl, GENERIC_CARD_IMAGE, isLongPhrase, resolveCardImage } from "@/lib/card-image";
import { t } from "@/lib/i18n";
import type { EnrichedWord } from "@/lib/ai/schemas";
import { useCardImage } from "@/components/use-card-image";

function normalize(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " ");
}

export function NewCardForm() {
  const router = useRouter();
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [target, setTarget] = useState("");
  const [translation, setTranslation] = useState("");
  const translationEdited = useRef(false);
  const [sentence, setSentence] = useState("");
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [selectedExample, setSelectedExample] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const translateId = useRef(0);
  const enrichId = useRef(0);
  const previewImage = useCardImage(target.trim());

  // Instant translation (silent) — no "preparing" UI
  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      if (!translationEdited.current) setTranslation("");
      return;
    }
    const id = ++translateId.current;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: value, from: targetLanguage || "en", to: nativeLanguage || "tr" }),
        });
        const data = await response.json();
        if (id !== translateId.current) return;
        if (!translationEdited.current && data.translation) setTranslation(data.translation);
      } catch {
        /* enrich may still fill translation */
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [target, nativeLanguage, targetLanguage]);

  // Silent enrich for examples + dictionary (no status text)
  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      setEnriched(null);
      return;
    }
    const id = ++enrichId.current;
    const timer = window.setTimeout(async () => {
      setError("");
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: value }),
        });
        const data = await response.json();
        if (id !== enrichId.current) return;
        if (!response.ok) throw new Error(data.error || "Enrich failed");
        setEnriched(data);
        setSelectedExample(0);
        setSentence(data.examples?.[0]?.english || "");
        if (!translationEdited.current && data.translation) setTranslation(data.translation);
      } catch {
        /* keep instant translation; dictionary appears when ready */
      }
    }, 500);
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
      if (!user) throw new Error(language === "tr" ? "Kart eklemek için giriş yapmalısın." : "Sign in before adding a card.");
      const normalizedTarget = normalize(target);
      const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle();
      if (existing) throw new Error(language === "tr" ? "Bu kelime zaten kartlarında bulunuyor." : "This word is already in your cards.");
      const match = enriched?.examples[selectedExample];
      const exampleTranslation = match?.english === sentence ? match.turkish : null;
      const trimmed = target.trim();
      let imageUrl: string | null = null;
      if (trimmed && !isLongPhrase(trimmed)) {
        imageUrl = await resolveCardImage(trimmed);
        if (imageUrl === GENERIC_CARD_IMAGE) imageUrl = null;
      } else {
        imageUrl = cardImageUrl(trimmed);
      }
      const cardPayload = {
        user_id: user.id,
        target: trimmed,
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
      if (cardError || !card) throw cardError ?? new Error(language === "tr" ? "Kart oluşturulamadı." : "Card could not be created.");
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

  const chips = enriched?.examples?.map((item) => item.english).filter(Boolean).slice(0, 3) || [];
  const langName: Record<string, { tr: string; en: string }> = {
    en: { tr: "İngilizce", en: "English" },
    tr: { tr: "Türkçe", en: "Turkish" },
    de: { tr: "Almanca", en: "German" },
    es: { tr: "İspanyolca", en: "Spanish" },
    fr: { tr: "Fransızca", en: "French" },
  };

  return (
    <CardEditorLayout
      target={target}
      translation={translation}
      example={sentence}
      onTargetChange={(value) => {
        translationEdited.current = false;
        setTarget(value);
      }}
      onTranslationChange={(value) => { translationEdited.current = true; setTranslation(value); }}
      onExampleChange={setSentence}
      onLookupTarget={() => {
        translationEdited.current = false;
        const value = target.trim();
        if (value.length < 2) return;
        void (async () => {
          try {
            const response = await fetch("/api/ai/card-enrich", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ target: value }),
            });
            const data = await response.json();
            if (!response.ok) return;
            setEnriched(data);
            setSelectedExample(0);
            setSentence(data.examples?.[0]?.english || "");
            if (data.translation) setTranslation(data.translation);
          } catch { /* keep current */ }
        })();
      }}
      exampleChips={chips}
      selectedExample={chips[selectedExample]}
      onChooseExample={chooseExample}
      saving={saving}
      error={error}
      onSubmit={submit}
      imageUrl={target.trim().length >= 2 ? previewImage : null}
      meaningTr={enriched?.definitionTurkish || ""}
      meaningEn={enriched?.definition || ""}
      partOfSpeech={enriched?.partOfSpeech || "—"}
      commonUseTr={enriched?.usageNoteTurkish || ""}
      commonUseEn={enriched?.usageNote || ""}
      synonyms={enriched?.synonyms || []}
      dictionaryExamples={enriched?.examples || []}
      phonetic={enriched?.phonetic || ""}
      showDictionary={Boolean(enriched)}
      submitLabel={saving ? t(language, "saving") : t(language, "save")}
      targetLabel={langName[targetLanguage]?.[language] || t(language, "english")}
      nativeLabel={langName[nativeLanguage]?.[language] || t(language, "turkish")}
      examplePlaceholder={t(language, "examplePlaceholder")}
    />
  );
}
