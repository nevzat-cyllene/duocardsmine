"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { hasThreeExamples, writeCardContent } from "@/lib/card-content";
import { clearPracticeCache } from "@/lib/practice-cache";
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
import { fetchCardEnrich } from "@/lib/card-enrich-client";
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

async function translateGloss(text: string, from: string, to: string, signal?: AbortSignal) {
  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, from, to }),
    signal,
  });
  if (!response.ok) return "";
  const data = (await response.json()) as { translation?: string };
  return String(data.translation || "").trim();
}

/** When example generation fails, still recover a gloss so the word can be saved. */
async function fallbackEnglishGloss(value: string, native: string, signal?: AbortSignal) {
  const typed = value.trim();
  if (!typed) return { translation: "", target: "" };
  try {
    const gloss = await translateGloss(typed, "en", native, signal);
    if (gloss && normalizeTarget(gloss) !== normalizeTarget(typed)) return { translation: gloss, target: "" };
    const head = await translateGloss(typed, native, "en", signal);
    if (head && normalizeTarget(head) !== normalizeTarget(typed)) return { translation: typed, target: head };
  } catch {
    /* keep the typed word */
  }
  return { translation: "", target: "" };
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
  const lookupEnglish = useCallback(async (value: string, signal?: AbortSignal) => {
    const id = ++enrichId.current;
    ++translateId.current;
    const native = nativeLanguage || "tr";
    const applyEnglishData = (data: EnrichedWord) => {
      const resolvedFromNative =
        data.inputLanguage === native
        && Boolean(data.target.trim())
        && normalizeTarget(data.target) !== normalizeTarget(value);
      setEnriched(data);
      writeClientDict(value, native, "en", data);
      if (resolvedFromNative) {
        // Keep card storage in the selected study language: a Turkish query
        // becomes an English headword with its Turkish meaning underneath.
        writeClientDict(data.target, native, "en", data);
        setTarget(data.target);
      }
      if (!translationEdited.current && (data.translation || resolvedFromNative)) {
        setTranslation(data.translation || value);
      }
    };
    const cached = readClientDict(value, native, "en");
    if (cached && hasThreeExamples(cached)) {
      const data = normalizeEnrichedWord(cached, value, {
        acceptModelTarget: cached.inputLanguage === native,
      });
      applyEnglishData(data);
      setLookingUp(false);
      setExamplesLoading(false);
      return;
    }
    setLookingUp(true);
    setExamplesLoading(true);
    setError("");
    const glossPromise = fallbackEnglishGloss(value, native, signal).then((gloss) => {
      if (signal?.aborted || id !== enrichId.current || translationEdited.current) return gloss;
      if (gloss.translation) setTranslation((prev) => (prev.trim() ? prev : gloss.translation));
      setLookingUp(false);
      return gloss;
    }).catch(() => ({ translation: "", target: "" }));
    try {
      const result = await fetchCardEnrich({ target: value, nativeLanguage: native, targetLanguage: "en" }, { signal, attempts: 1 });
      if (signal?.aborted || id !== enrichId.current) return;
      const body = result.ok ? result.data : null;
      const hasDictionary = Boolean(
        body
        && (
          (body.translation || "").trim()
          || body.examples?.some((item) => item.english.trim())
          || (body.definitionTurkish || body.definition || "").trim()
          || (body.usageNoteTurkish || body.usageNote || "").trim()
        ),
      );
      if (body && hasDictionary) {
        applyEnglishData(body);
        return;
      }
      let gloss = await glossPromise;
      if (!gloss.translation && !signal?.aborted && id === enrichId.current) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (!signal?.aborted && id === enrichId.current) gloss = await fallbackEnglishGloss(value, native, signal);
      }
      if (signal?.aborted || id !== enrichId.current) return;
      if (gloss.translation) {
        if (!translationEdited.current) setTranslation(gloss.translation);
        if (gloss.target && normalizeTarget(gloss.target) !== normalizeTarget(value)) setTarget(gloss.target);
        return;
      }
      setError(language === "tr" ? "Örnekler hazırlanamadı. Tekrar dene; yazdığın metin korunuyor." : "Examples could not be prepared. Retry; your text is preserved.");
    } finally {
      if (id === enrichId.current && !signal?.aborted) {
        setLookingUp(false);
        setExamplesLoading(false);
      }
    }
  }, [nativeLanguage, language]);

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
    if ((targetLanguage || "en") === "en") {
      const abort = new AbortController();
      const cached = readClientDict(value, nativeLanguage || "tr", "en");
      const timer = window.setTimeout(() => void lookupEnglish(value, abort.signal), hasThreeExamples(cached) ? 0 : 450);
      return () => { window.clearTimeout(timer); abort.abort(); };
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

    // Gloss + examples fire in parallel — short pause only to avoid per-keystroke stampede.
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
    }, hadInstant ? 0 : 16);

    const enrichTimer = window.setTimeout(async () => {
      if (enrichRequestId !== enrichId.current) return;
      setError("");
      const studySpeech = appLangToSpeechLang(study, readLearnOptions().accent);
      try {
        const result = await fetchCardEnrich(
          { target: value, nativeLanguage: native, targetLanguage: study },
          { signal: enrichAbort.signal, attempts: 2 },
        );
        if (enrichRequestId !== enrichId.current || enrichAbort.signal.aborted) return;
        if (!result.ok) {
          // Keep UI calm — shimmer already stopped; user can tap translate if needed.
          return;
        }
        const data = result.data;
        setEnriched(data);
        writeClientDict(value, native, study, data);
        applyGloss(data.translation, "enrich");
        const exampleCount = Array.isArray(data.examples) ? data.examples.length : 0;
        if (exampleCount > 0) {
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
      } finally {
        if (enrichRequestId === enrichId.current) setExamplesLoading(false);
      }
    }, hadInstant ? 0 : 140);

    return () => {
      window.clearTimeout(glossTimer);
      window.clearTimeout(enrichTimer);
      enrichAbort.abort();
    };
  }, [target, language, nativeLanguage, targetLanguage, lookupEnglish]);

  async function lookupTarget() {
    const value = target.trim();
    if (value.length < 2) return;
    translationEdited.current = false;
    if ((targetLanguage || "en") === "en") { await lookupEnglish(value); return; }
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

      const enrichPromise = fetchCardEnrich(
        { target: value, nativeLanguage: native, targetLanguage: study },
        { attempts: 2 },
      ).then((result) => {
        if (enrichRequestId !== enrichId.current) return;
        if (!result.ok) return;
        setEnriched(result.data);
        writeClientDict(value, native, study, result.data);
        applyGloss(result.data.translation, "enrich");
        setError("");
      });

      await Promise.all([translatePromise, enrichPromise]);
    } catch {
      /* silent — no red Groq banners */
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
    clearPracticeCache();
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
    }, { force: true });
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
      if (!trimmed || !translation.trim()) throw new Error(language === "tr" ? "Kelime ve çevirisini tamamla." : "Enter a word and its translation.");
      if (duplicateId) {
        throw new Error(t(language, "wordAlreadyInCards"));
      }
      if ((targetLanguage || "en") !== "en" && (isUnsafeLearnerText(trimmed) || isUnsafeLearnerText(translation))) {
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
      let rawExampleTr = match?.turkish || "";
      if ((targetLanguage || "en") === "en" && rawExample && !rawExampleTr) {
        const response = await fetch("/api/translate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: rawExample, from: "en", to: nativeLanguage || "tr" }),
          signal: AbortSignal.timeout(15000),
        });
        const translated = await response.json();
        if (!response.ok || !translated.translation) throw new Error(language === "tr" ? "Cümle çevrilemedi. Lütfen tekrar dene." : "Could not translate the example. Please retry.");
        rawExampleTr = translated.translation;
      }
      const safeExample = (targetLanguage || "en") === "en" ? { english: rawExample, turkish: rawExampleTr } : rawExample
        ? sanitizeExamplePair(rawExample, rawExampleTr, trimmed, translation.trim())
        : { english: "", turkish: "" };
      const safeFields = sanitizeCardTextFields({
        target: trimmed,
        translation: translation.trim() || null,
        definition: enriched?.definition || null,
        example: safeExample.english || null,
        example_translation: safeExample.turkish || null,
      }, (targetLanguage || "en") === "en");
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
      const notes = studyLanguage === "en" ? writeCardContent(null, {
        target: trimmed, nativeLanguage: nativeLanguage || "tr",
        definitionTurkish: enriched?.definitionTurkish || "",
        examples: enriched?.examples || [],
      }) : null;
      const cardPayload = {
        notes,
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
        notes,
        study_language: studyLanguage,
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
    if ((targetLanguage || "en") === "en") return "";
    if (gloss) return nativeDefinitionFromGloss(gloss, headword, nativeLanguage || "tr", enriched?.partOfSpeech);
    return def;
  })();
  const meaningEn = (() => {
    const def = enriched?.definition?.trim() || "";
    if (def && !isKuMeaningPlaceholder(def, headword)) return def;
    if ((targetLanguage || "en") === "en") return "";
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
        if ((targetLanguage || "en") === "en") {
          ++enrichId.current; ++translateId.current;
          setTranslation(""); setEnriched(null); setSentence("");
          setExamplesLoading(value.trim().length >= 2);
        }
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
      saveDisabled={(targetLanguage || "en") === "en" && !translation.trim()}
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
