"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { useCardImage } from "@/components/use-card-image";
import { GENERIC_CARD_IMAGE, isLongPhrase, resolveCardImage } from "@/lib/card-image";
import { writeClientDict } from "@/lib/card-dictionary";
import { clearLearnCache } from "@/lib/learn-cache";
import { assertCanAddCard } from "@/lib/plan-gate";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import { appLanguageLabel } from "@/lib/language-labels";
import type { EnrichedWord } from "@/lib/ai/schemas";
import type { AppLanguage } from "@/components/language-provider";
import { isUnsafeLearnerText, sanitizeCardTextFields, sanitizeExamplePair } from "@/lib/example-safety";
import { prefetchSpeech, prefetchSpeechQueue } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { readLearnOptions } from "@/lib/learn-options";

/** Empty [] brackets are ignored; text inside brackets makes the card unique ("bank [river]"). */
export function normalizeTarget(value: string) {
  return value
    .normalize("NFKC")
    .replace(/\[\s*\]/g, "")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/[.,!?;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type Session = { supabase: SupabaseClient; userId: string; email: string | null };

export function NewCardForm() {
  const router = useRouter();
  const { flash } = useSaveToast();
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [target, setTarget] = useState("");
  const [translation, setTranslation] = useState("");
  const translationEdited = useRef(false);
  const [sentence, setSentence] = useState("");
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [examplesLoading, setExamplesLoading] = useState(false);
  const translateId = useRef(0);
  const enrichId = useRef(0);
  const duplicateCheckId = useRef(0);
  const sessionRef = useRef<Promise<Session | null> | null>(null);
  const previewImage = useCardImage(target.trim(), null, enriched?.imageScene, enriched?.definition);

  function session() {
    if (!sessionRef.current) {
      sessionRef.current = (async () => {
        try {
          const supabase = await createClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return null;
          return { supabase, userId: user.id, email: user.email || null };
        } catch {
          return null;
        }
      })();
    }
    return sessionRef.current;
  }

  async function findDuplicate(value: string): Promise<string | null> {
    const normalized = normalizeTarget(value);
    if (!normalized) return null;
    const current = await session();
    if (!current) return null;
    const studyLanguage = (targetLanguage || "en").toLowerCase();
    const query = current.supabase
      .from("cards")
      .select("id")
      .eq("user_id", current.userId)
      .eq("normalized_target", normalized)
      .is("deck_id", null)
      .limit(1);
    // Prefer same-language duplicate check; fall back if column not migrated yet.
    const withLang = await query.eq("study_language", studyLanguage).maybeSingle();
    if (!withLang.error) return withLang.data?.id || null;
    const legacy = await current.supabase
      .from("cards")
      .select("id")
      .eq("user_id", current.userId)
      .eq("normalized_target", normalized)
      .is("deck_id", null)
      .limit(1)
      .maybeSingle();
    return legacy.data?.id || null;
  }

  // Live duplicate detection (DuoCards "Duplicated card.")
  useEffect(() => {
    const value = target.trim();
    const id = ++duplicateCheckId.current;
    if (value.length < 1) {
      setDuplicateId(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      const found = await findDuplicate(value);
      if (id === duplicateCheckId.current) setDuplicateId(found);
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, targetLanguage]);

  // Instant translation — spinner on the translate icon until the meaning lands
  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      if (!translationEdited.current) setTranslation("");
      setLookingUp(false);
      return;
    }
    const id = ++translateId.current;
    setLookingUp(true);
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
      } finally {
        if (id === translateId.current) setLookingUp(false);
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [target, nativeLanguage, targetLanguage]);

  // Silent enrich for example chips + dictionary. The example field stays empty until the user picks one.
  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      setEnriched(null);
      setExamplesLoading(false);
      return;
    }
    const id = ++enrichId.current;
    setExamplesLoading(true);
    const timer = window.setTimeout(async () => {
      setError("");
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: value,
            nativeLanguage: nativeLanguage || "tr",
            targetLanguage: targetLanguage || "en",
          }),
        });
        const data = await response.json();
        if (id !== enrichId.current) return;
        if (!response.ok) throw new Error(data.error || "Enrich failed");
        setEnriched(data);
        writeClientDict(value, nativeLanguage || "tr", targetLanguage || "en", data);
        if (!translationEdited.current && data.translation) setTranslation(data.translation);
        if (!Array.isArray(data.examples) || data.examples.length === 0) {
          setError(t(language, "examplesRetry"));
        } else {
          const studyLang = appLangToSpeechLang(targetLanguage || "en", readLearnOptions().accent);
          void prefetchSpeech(value, { lang: studyLang });
          const lines = data.examples
            .map((ex: { english?: string }) => (ex.english || "").trim())
            .filter(Boolean)
            .slice(0, 4);
          if (lines.length) void prefetchSpeechQueue(lines, { lang: "en-US" });
        }
      } catch (caught) {
        if (id === enrichId.current) {
          setError(
            caught instanceof Error
              ? caught.message
              : t(language, "examplesFailed"),
          );
        }
      } finally {
        if (id === enrichId.current) setExamplesLoading(false);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [target, language, nativeLanguage, targetLanguage]);

  async function lookupTarget() {
    const value = target.trim();
    if (value.length < 2) return;
    translationEdited.current = false;
    setLookingUp(true);
    setExamplesLoading(true);
    setError("");
    const translateRequestId = ++translateId.current;
    const enrichRequestId = ++enrichId.current;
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
          body: JSON.stringify({
            target: value,
            nativeLanguage: nativeLanguage || "tr",
            targetLanguage: targetLanguage || "en",
          }),
        }),
      ]);
      const translateData = await translateRes.json();
      const enrichData = await enrichRes.json();
      if (translateRequestId !== translateId.current) return;
      if (enrichRes.ok) {
        if (enrichRequestId === enrichId.current) setEnriched(enrichData);
        if (enrichData.translation) setTranslation(enrichData.translation);
        else if (translateData.translation) setTranslation(translateData.translation);
        if (!Array.isArray(enrichData.examples) || enrichData.examples.length === 0) {
          setError(t(language, "examplesMissing"));
        }
      } else {
        if (translateData.translation) setTranslation(translateData.translation);
        setError(enrichData.error || t(language, "examplesFailed"));
      }
    } catch {
      setError(t(language, "examplesFailed"));
    } finally {
      if (translateRequestId === translateId.current) setLookingUp(false);
      if (enrichRequestId === enrichId.current) setExamplesLoading(false);
    }
  }

  function chooseExample(english: string) {
    setSentence(english);
  }

  function editOriginal() {
    if (duplicateId) router.push(`/cards/${duplicateId}/edit`);
  }

  async function resetProgress() {
    if (!duplicateId || duplicateBusy) return;
    setDuplicateBusy(true);
    try {
      const response = await fetch(`/api/cards/${duplicateId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (!response.ok) throw new Error();
      clearLearnCache();
      flash(t(language, "saved"));
      router.push("/learn");
    } catch {
      setError(t(language, "progressResetFailed"));
      setDuplicateBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const current = await session();
      if (!current) throw new Error(t(language, "signInToAdd"));
      const { supabase, userId, email } = current;
      try {
        await assertCanAddCard(supabase, userId, email, language);
      } catch (limitErr) {
        window.dispatchEvent(new CustomEvent("duocards:quota-exceeded"));
        throw limitErr;
      }
      const trimmed = target.trim();
      const normalizedTarget = normalizeTarget(trimmed);
      const existing = await findDuplicate(trimmed);
      if (existing) {
        setDuplicateId(existing);
        throw new Error(t(language, "wordAlreadyInCards"));
      }
      if (isUnsafeLearnerText(trimmed) || isUnsafeLearnerText(translation)) {
        throw new Error(
          language === "tr"
            ? "Bu ifade sınıf ortamı için uygun değil. Lütfen başka bir kelime/cümle gir."
            : "That phrase isn't classroom-safe. Please enter a different word or sentence.",
        );
      }
      const match = enriched?.examples.find((item) => item.english === sentence.trim());
      const rawExample = sentence.trim();
      const rawExampleTr = match?.turkish || "";
      const safeExample = rawExample
        ? sanitizeExamplePair(rawExample, rawExampleTr, trimmed, translation.trim())
        : { english: "", turkish: "" };
      const safeFields = sanitizeCardTextFields({
        target: trimmed,
        translation: translation.trim() || null,
        definition: enriched?.definition || null,
        example: safeExample.english || null,
        example_translation: safeExample.turkish || null,
      });
      let imageUrl: string | null = null;
      if (trimmed && !isLongPhrase(trimmed) && enriched?.imageScene) {
        imageUrl = await resolveCardImage(trimmed, enriched.imageScene, enriched.definition);
        if (imageUrl === GENERIC_CARD_IMAGE) imageUrl = null;
      }
      const studyLanguage = (targetLanguage || "en").toLowerCase();
      const cardPayload = {
        user_id: userId,
        target: safeFields.target,
        normalized_target: normalizeTarget(safeFields.target),
        study_language: studyLanguage,
        translation: safeFields.translation,
        definition: safeFields.definition || null,
        example: safeFields.example || null,
        example_translation: safeFields.example_translation || null,
        part_of_speech: enriched?.partOfSpeech || null,
        phonetic: enriched?.phonetic || null,
        synonyms: enriched?.synonyms || [],
        collocations: enriched?.collocations || [],
        usage_note: `${enriched?.usageNote || ""}\n${enriched?.usageNoteTurkish || ""}`.trim() || null,
        cefr_level: enriched?.cefrLevel || null,
        image_url: imageUrl,
      };
      let { data: card, error: cardError } = await supabase.from("cards").insert(cardPayload).select("id").single();
      if (cardError && /study_language/i.test(cardError.message || "")) {
        const withoutStudy = Object.fromEntries(
          Object.entries(cardPayload).filter(([key]) => key !== "study_language"),
        );
        const retry = await supabase.from("cards").insert(withoutStudy).select("id").single();
        card = retry.data;
        cardError = retry.error;
      }
      if (cardError && /image_url|schema cache|column/i.test(cardError.message || "")) {
        const legacyPayload = Object.fromEntries(
          Object.entries(cardPayload).filter(([key]) => key !== "image_url" && key !== "study_language"),
        );
        const legacyInsert = await supabase.from("cards").insert(legacyPayload).select("id").single();
        card = legacyInsert.data;
        cardError = legacyInsert.error;
      }
      if (cardError || !card) throw cardError ?? new Error(t(language, "cardCreateFailed"));
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: userId, state: "NEW", review_box: 0 });
      if (progressError) {
        await supabase.from("cards").delete().eq("id", card.id);
        throw progressError;
      }
      clearLearnCache();
      flash(t(language, "saved"));
      // Soft navigate — no router.refresh() (that flashed a white wait).
      router.push("/learn");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı.");
      setSaving(false);
    }
  }

  const chips = enriched?.examples?.map((item) => item.english).filter(Boolean).slice(0, 3) || [];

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
      onLookupTarget={() => void lookupTarget()}
      onLookupNative={() => void lookupTarget()}
      lookingUp={lookingUp}
      examplesLoading={examplesLoading}
      exampleChips={chips}
      selectedExample={sentence}
      onChooseExample={chooseExample}
      saving={saving}
      duplicate={duplicateId ? { onEditOriginal: editOriginal, onResetProgress: () => void resetProgress(), busy: duplicateBusy } : null}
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
      targetLabel={appLanguageLabel(targetLanguage as AppLanguage, language)}
      nativeLabel={appLanguageLabel(nativeLanguage as AppLanguage, language)}
      examplePlaceholder={t(language, "examplePlaceholder")}
    />
  );
}
