"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { CardEditorLayout } from "@/components/card-editor-layout";
import { useCardImage } from "@/components/use-card-image";
import { cardImageUrl, GENERIC_CARD_IMAGE, isLongPhrase } from "@/lib/card-image";
import { isUsableDictionary, readClientDict, writeClientDict } from "@/lib/card-dictionary";
import { prioritizeLearnCard, writeFocusCard } from "@/lib/focus-card";
import { readHomeCache, writeHomeCache } from "@/lib/home-cache";
import { warmHomeFromApi } from "@/lib/home-warm";
import {
  isKuMeaningPlaceholder,
  nativeDefinitionFromGloss,
  studyDefinitionFromGloss,
} from "@/lib/ku-dictionary-copy";
import { assertCanAddCard } from "@/lib/plan-gate";
import { useSaveToast } from "@/components/save-toast";
import { t } from "@/lib/i18n";
import { appLanguageLabel } from "@/lib/language-labels";
import { normalizeEnrichedWord, type EnrichedWord } from "@/lib/ai/schemas";
import type { AppLanguage } from "@/components/language-provider";
import { isUnsafeLearnerText, sanitizeCardTextFields, sanitizeExamplePair } from "@/lib/example-safety";
import { readLearnCache, writeLearnCache } from "@/lib/learn-cache";
import type { LearnCard } from "@/lib/learn-types";
import { prefetchSpeech, prefetchSpeechQueue } from "@/lib/speech";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { readLearnOptions } from "@/lib/learn-options";
import { DAILY_FIRE_GOAL } from "@/lib/streak";
import { isStudyLanguageReady } from "@/lib/study-language-support";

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

/** Prefer a fuller phrase gloss over a short enrich stub (e.g. "hızlı" wiping a complete sense). */
function pickBetterGloss(
  current: string,
  incoming: string,
  source: "translate" | "enrich",
): string {
  const cur = current.trim();
  const next = incoming.trim();
  if (!next) return cur;
  if (!cur) return next;
  if (source === "enrich") {
    const curWords = cur.split(/\s+/).filter(Boolean).length;
    const nextWords = next.split(/\s+/).filter(Boolean).length;
    if (nextWords <= 2 && curWords > nextWords) return cur;
    if (cur.length > next.length + 3) return cur;
  }
  if (source === "translate" && next.length < cur.length && cur.split(/\s+/).length > next.split(/\s+/).length) {
    return cur;
  }
  return next;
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
  // Meaning hint = gloss first (TR/EN) so KU headwords get the same icon/image lock as English lemmas.
  const meaningHint =
    translation.trim()
    || enriched?.translation?.trim()
    || enriched?.definitionTurkish?.trim()
    || enriched?.definition?.trim()
    || "";
  const previewImage = useCardImage(target.trim(), null, enriched?.imageScene, meaningHint);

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

  // Warm auth + prefetch learn so Save → card is one hop, not a cold start.
  useEffect(() => {
    void session();
    router.prefetch("/learn");
  }, [router]);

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

  // Gloss fires quickly; enrich waits for a typing pause so we don't stampede Groq (429).
  // Session cache paints instantly; network upgrades in the background.
  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) {
      if (!translationEdited.current) setTranslation("");
      setLookingUp(false);
      setEnriched(null);
      setExamplesLoading(false);
      return;
    }
    const translateRequestId = ++translateId.current;
    const enrichRequestId = ++enrichId.current;
    const native = nativeLanguage || "tr";
    const study = targetLanguage || "en";
    const cached = readClientDict(value, native, study);
    const hadInstant = Boolean(cached && isUsableDictionary(cached));
    const enrichAbort = new AbortController();
    if (hadInstant && cached) {
      const instant = normalizeEnrichedWord(cached, value);
      setEnriched(instant);
      if (!translationEdited.current && instant.translation) {
        setTranslation((prev) => pickBetterGloss(prev, instant.translation, "enrich"));
      }
      setLookingUp(false);
      setExamplesLoading(instant.examples.length === 0);
      setError("");
    } else {
      setLookingUp(true);
      setExamplesLoading(true);
    }

    const applyGloss = (gloss: string | undefined, source: "translate" | "enrich") => {
      const text = (gloss || "").trim();
      if (!text) return false;
      if (translateRequestId !== translateId.current) return false;
      if (translationEdited.current) return false;
      setTranslation((prev) => pickBetterGloss(prev, text, source));
      setLookingUp(false);
      return true;
    };

    // Fast path: translation only (~60ms pause).
    const glossTimer = window.setTimeout(() => {
      void fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, from: study, to: native }),
      })
        .then((response) => response.json())
        .then((data) => {
          applyGloss(data.translation, "translate");
        })
        .catch(() => undefined)
        .finally(() => {
          if (translateRequestId === translateId.current) setLookingUp(false);
        });
    }, hadInstant ? 0 : 60);

    // Slow path: examples — wait for typing pause so partial words don't burn Groq quota.
    const enrichTimer = window.setTimeout(async () => {
      if (enrichRequestId !== enrichId.current) return;
      setError((prev) => (hadInstant ? prev : ""));
      const studySpeech = appLangToSpeechLang(study, readLearnOptions().accent);
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target: value,
            nativeLanguage: native,
            targetLanguage: study,
          }),
          signal: enrichAbort.signal,
        });
        const data = await response.json();
        if (enrichRequestId !== enrichId.current) return;
        if (!response.ok) {
          if (response.status === 429 || data?.code === "ENRICH_BUSY") {
            if (!hadInstant) setError(t(language, "examplesRetry"));
            return;
          }
          throw new Error(data.error || "Enrich failed");
        }
        setEnriched(data);
        writeClientDict(value, native, study, data);
        applyGloss(data.translation, "enrich");
        const exampleCount = Array.isArray(data.examples) ? data.examples.length : 0;
        if (exampleCount === 0) {
          if (!hadInstant) setError(t(language, "examplesRetry"));
        } else {
          setError("");
          void prefetchSpeech(value, { lang: studySpeech });
          const lines = data.examples
            .map((ex: { english?: string }) => (ex.english || "").trim())
            .filter(Boolean)
            .slice(0, 4);
          if (lines.length) void prefetchSpeechQueue(lines, { lang: studySpeech });
        }
      } catch {
        if (enrichAbort.signal.aborted) return;
        if (enrichRequestId === enrichId.current && !hadInstant) {
          setError(t(language, "examplesRetry"));
        }
      } finally {
        if (enrichRequestId === enrichId.current) setExamplesLoading(false);
      }
    }, hadInstant ? 0 : 420);

    return () => {
      window.clearTimeout(glossTimer);
      window.clearTimeout(enrichTimer);
      enrichAbort.abort();
    };
  }, [target, language, nativeLanguage, targetLanguage]);

  async function lookupTarget() {
    const value = target.trim();
    if (value.length < 2) return;
    translationEdited.current = false;
    const native = nativeLanguage || "tr";
    const study = targetLanguage || "en";
    const cached = readClientDict(value, native, study);
    if (cached && isUsableDictionary(cached)) {
      const instant = normalizeEnrichedWord(cached, value);
      setEnriched(instant);
      if (instant.translation) {
        setTranslation((prev) => pickBetterGloss(prev, instant.translation, "enrich"));
      }
      setLookingUp(false);
      setExamplesLoading(instant.examples.length === 0);
    } else {
      setLookingUp(true);
      setExamplesLoading(true);
    }
    setError("");
    const translateRequestId = ++translateId.current;
    const enrichRequestId = ++enrichId.current;
    const applyGloss = (gloss: string | undefined, source: "translate" | "enrich") => {
      const text = (gloss || "").trim();
      if (!text || translateRequestId !== translateId.current) return;
      setTranslation((prev) => pickBetterGloss(prev, text, source));
      setLookingUp(false);
    };
    try {
      // Apply gloss as soon as translate lands — don't wait for enrich.
      const translatePromise = fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, from: study, to: native }),
      })
        .then((response) => response.json())
        .then((data) => {
          if (translateRequestId !== translateId.current) return;
          applyGloss(data.translation, "translate");
        })
        .catch(() => undefined);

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
        if (enrichRequestId !== enrichId.current) return;
        if (enrichRes.ok) {
          setEnriched(enrichData);
          writeClientDict(value, native, study, enrichData);
          applyGloss(enrichData.translation, "enrich");
          if (!Array.isArray(enrichData.examples) || enrichData.examples.length === 0) {
            setError(t(language, "examplesMissing"));
          } else {
            setError("");
          }
        } else {
          setError(enrichData.error || t(language, "examplesFailed"));
        }
      });

      await Promise.all([translatePromise, enrichPromise]);
    } catch {
      if (enrichRequestId === enrichId.current) setError(t(language, "examplesFailed"));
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

  function seedAfterSave(card: LearnCard, studyLanguage: string) {
    writeFocusCard(card);
    const existing = readLearnCache(studyLanguage);
    writeLearnCache({
      queue: prioritizeLearnCard(existing?.queue || [], card),
      streakStats: existing?.streakStats || {
        streakDays: 0,
        todayFires: 0,
        dailyGoal: DAILY_FIRE_GOAL,
        todayGoalMet: false,
      },
      fetchedAt: Date.now(),
      studyLanguage,
    });
    const dashCard = {
      id: card.id,
      target: card.target,
      translation: card.translation,
      example: card.example,
      image_url: card.image_url,
      created_at: new Date().toISOString(),
      state: "NEW" as const,
      review_box: 0,
      due_at: null as string | null,
      study_language: studyLanguage,
    };
    const home = readHomeCache(studyLanguage);
    if (home) {
      writeHomeCache({
        ...home,
        cards: [dashCard, ...home.cards.filter((item) => item.id !== card.id)],
        learn: {
          ...home.learn,
          queue: prioritizeLearnCard(home.learn?.queue || [], card),
          studyLanguage,
          fetchedAt: Date.now(),
        },
        fetchedAt: Date.now(),
        studyLanguage,
      });
    }
    // Warm can race ahead of DB replication and drop the just-saved card — merge it back.
    void warmHomeFromApi(studyLanguage).then((ok) => {
      if (!ok) return;
      const fresh = readHomeCache(studyLanguage);
      if (!fresh || fresh.cards.some((item) => item.id === card.id)) return;
      writeHomeCache({
        ...fresh,
        cards: [dashCard, ...fresh.cards],
        learn: {
          ...fresh.learn,
          queue: prioritizeLearnCard(fresh.learn?.queue || [], card),
          studyLanguage,
          fetchedAt: Date.now(),
        },
      });
    });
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
      flash(t(language, "saved"));
      router.replace(`/learn?card=${encodeURIComponent(duplicateId)}`);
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
      if (!isStudyLanguageReady(targetLanguage)) {
        throw new Error(t(language, "studyLangSoonHint"));
      }
      const trimmed = target.trim();
      if (duplicateId) {
        throw new Error(t(language, "wordAlreadyInCards"));
      }
      if (isUnsafeLearnerText(trimmed) || isUnsafeLearnerText(translation)) {
        throw new Error(
          language === "tr"
            ? "Bu ifade sınıf ortamı için uygun değil. Lütfen başka bir kelime/cümle gir."
            : "That phrase isn't classroom-safe. Please enter a different word or sentence.",
        );
      }

      const current = await session();
      if (!current) throw new Error(t(language, "signInToAdd"));
      const { supabase, userId, email } = current;

      // Quota + duplicate in parallel (live check already ran; this is a race-safe confirm).
      const [gateResult, existing] = await Promise.all([
        assertCanAddCard(supabase, userId, email, language).then(
          (ok) => ({ ok: true as const, value: ok }),
          (err: unknown) => ({ ok: false as const, error: err }),
        ),
        findDuplicate(trimmed),
      ]);
      if (!gateResult.ok) {
        window.dispatchEvent(new CustomEvent("duocards:quota-exceeded"));
        throw gateResult.error instanceof Error
          ? gateResult.error
          : new Error(String(gateResult.error || "Quota"));
      }
      if (existing) {
        setDuplicateId(existing);
        throw new Error(t(language, "wordAlreadyInCards"));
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
      const imageMeaning =
        translation.trim()
        || enriched?.translation?.trim()
        || enriched?.definitionTurkish?.trim()
        || enriched?.definition?.trim()
        || "";
      // Sync URL only — never block save on image generation.
      let imageUrl: string | null = null;
      if (trimmed && !isLongPhrase(trimmed) && (enriched?.imageScene || imageMeaning)) {
        const url = cardImageUrl(trimmed, 512, enriched?.imageScene || undefined, imageMeaning);
        imageUrl = url === GENERIC_CARD_IMAGE ? null : url;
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
      let strippedStudyLanguage = false;
      let { data: card, error: cardError } = await supabase.from("cards").insert(cardPayload).select("id").single();
      if (cardError && /study_language/i.test(cardError.message || "")) {
        const withoutStudy = Object.fromEntries(
          Object.entries(cardPayload).filter(([key]) => key !== "study_language"),
        );
        const retry = await supabase.from("cards").insert(withoutStudy).select("id").single();
        card = retry.data;
        cardError = retry.error;
        strippedStudyLanguage = true;
      }
      // Only drop image_url on image/schema errors — keep study_language so KU cards stay in queue.
      if (cardError && /image_url|schema cache/i.test(cardError.message || "")) {
        const withoutImage = Object.fromEntries(
          Object.entries(cardPayload).filter(([key]) => key !== "image_url"),
        );
        const legacyInsert = await supabase.from("cards").insert(withoutImage).select("id").single();
        card = legacyInsert.data;
        cardError = legacyInsert.error;
      }
      if (cardError || !card) throw cardError ?? new Error(t(language, "cardCreateFailed"));
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: userId, state: "NEW", review_box: 0 });
      if (progressError) {
        await supabase.from("cards").delete().eq("id", card.id);
        throw progressError;
      }
      // Only patch study_language when the column was missing on insert — don't block navigation.
      if (strippedStudyLanguage) {
        void supabase
          .from("cards")
          .update({ study_language: studyLanguage })
          .eq("id", card.id)
          .eq("user_id", userId);
      }
      const learnCard: LearnCard = {
        id: card.id,
        target: safeFields.target,
        translation: safeFields.translation,
        definition: safeFields.definition || null,
        example: safeFields.example || null,
        example_translation: safeFields.example_translation || null,
        phonetic: enriched?.phonetic || null,
        image_url: imageUrl,
        synonyms: enriched?.synonyms || null,
        usage_note: `${enriched?.usageNote || ""}\n${enriched?.usageNoteTurkish || ""}`.trim() || null,
        progress: { state: "NEW", review_box: 0, due_at: null },
      };
      // Seed caches first so /learn paints the card instantly — then navigate (toast rides along).
      seedAfterSave(learnCard, studyLanguage);
      router.replace(`/learn?card=${encodeURIComponent(card.id)}`);
      flash(t(language, "saved"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı.");
      setSaving(false);
    }
  }

  const chips = enriched?.examples?.map((item) => item.english).filter(Boolean).slice(0, 3) || [];
  const headword = target.trim();
  const gloss = translation.trim() || enriched?.translation?.trim() || "";
  const meaningTr = (() => {
    const def = enriched?.definitionTurkish?.trim() || "";
    if (def && !isKuMeaningPlaceholder(def, headword)) return def;
    if (gloss) return nativeDefinitionFromGloss(gloss, headword, nativeLanguage || "tr", enriched?.partOfSpeech);
    return def;
  })();
  const meaningEn = (() => {
    const def = enriched?.definition?.trim() || "";
    if (def && !isKuMeaningPlaceholder(def, headword)) return def;
    if (gloss) return studyDefinitionFromGloss(gloss, headword, nativeLanguage || "tr", enriched?.partOfSpeech);
    return def;
  })();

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
      iconKey={enriched?.iconKey || null}
      meaningHint={meaningHint}
      meaningTr={meaningTr}
      meaningEn={meaningEn}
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
