"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Folder, ImagePlus, Languages } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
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

  function chooseExample(index: number) {
    setSelectedExample(index);
    setSentence(enriched?.examples[index]?.english || "");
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
      const exampleTranslation = enriched?.examples[selectedExample]?.english === sentence ? enriched.examples[selectedExample].turkish : null;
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
  const meaningTr = enriched?.definitionTurkish || enriched?.definition || "";
  const part = enriched?.partOfSpeech || "—";
  const commonUse = enriched?.usageNoteTurkish || enriched?.usageNote || "";

  return (
    <form onSubmit={submit} className="space-y-5 pb-8">
      <div className="relative flex items-start justify-center pt-1">
        <button type="button" aria-label="Klasör" className="absolute left-0 top-1 text-slate-300">
          <Folder size={28} strokeWidth={1.6} />
        </button>
        <div className="relative flex h-[88px] w-[88px] items-center justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-100 text-slate-300">
            <ImagePlus size={36} strokeWidth={1.5} />
          </div>
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#00A3E0] text-xl font-light text-white shadow-md">+</span>
        </div>
      </div>

      <label className="block px-1">
        <span className="text-[13px] font-medium text-[#00A3E0]">English</span>
        <div className="mt-1 flex items-end gap-2 border-b-2 border-[#00A3E0] pb-2">
          <input
            required
            autoFocus
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="seize"
            className="min-w-0 flex-1 bg-transparent text-[24px] font-semibold text-slate-800 outline-none placeholder:text-slate-300"
          />
          <span className="mb-0.5 text-[#00A3E0]"><Languages size={22} /></span>
        </div>
      </label>

      {loading && (
        <div className="px-1 text-sm text-muted">
          <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-[#00A3E0]" />
          {tr ? "Kelime anlamı ve örnekler hazırlanıyor…" : "Preparing meaning and examples…"}
        </div>
      )}

      {(enriched || translation) && (
        <label className="block px-1">
          <span className="text-[13px] font-medium text-slate-400">Turkish</span>
          <div className="mt-1 flex items-end gap-2 border-b border-slate-200 pb-2">
            <input
              value={translation}
              onChange={(event) => { translationEdited.current = true; setTranslation(event.target.value); }}
              className="min-w-0 flex-1 bg-transparent text-[22px] font-medium text-slate-800 outline-none"
            />
            <span className="mb-0.5 text-slate-300"><Languages size={22} /></span>
          </div>
        </label>
      )}

      {enriched && (
        <>
          <label className="block px-1">
            <span className="sr-only">Example of usage</span>
            <textarea
              value={sentence}
              onChange={(event) => setSentence(event.target.value)}
              placeholder="Example of usage (English)"
              rows={2}
              className="w-full resize-none border-0 border-b border-slate-200 bg-transparent pb-2 text-[16px] leading-6 text-slate-700 outline-none placeholder:text-slate-400"
            />
          </label>

          <div className="space-y-2 px-1">
            {enriched.examples.slice(0, 3).map((example, index) => (
              <button
                type="button"
                key={`${example.english}-${index}`}
                onClick={() => chooseExample(index)}
                className={`block w-full rounded-xl border px-4 py-3 text-left text-[14px] leading-5 transition ${
                  selectedExample === index && sentence === example.english
                    ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                    : "border-emerald-300/80 bg-emerald-50/70 text-emerald-700"
                }`}
              >
                {example.english}
              </button>
            ))}
          </div>
        </>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <button
        disabled={saving || !enriched || loading}
        type="submit"
        className="h-14 w-full rounded-full bg-[#00A3E0] text-base font-bold tracking-wide text-white shadow-md disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? (tr ? "KAYDEDİLİYOR…" : "SAVING…") : (tr ? "KAYDET" : "SAVE")}
      </button>

      {enriched && (
        <section className="rounded-2xl border border-slate-100 bg-white px-5 py-5 shadow-sm">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="text-[17px] font-bold leading-snug text-slate-700">
              &quot;{titleWord}&quot; Kelimesinin Anlamı ve Kullanımı
            </h2>
            <div className="flex shrink-0 gap-1 pt-0.5 text-lg" aria-hidden>
              <span>🇹🇷</span>
              <span>🇬🇧</span>
            </div>
          </div>
          <p className="text-[15px] leading-6 text-slate-600">{meaningTr}</p>
          <h3 className="mt-5 text-[16px] font-bold text-slate-700">Özellikler</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-[15px] leading-6 text-slate-600">
            <li><span className="font-semibold text-slate-700">Tür:</span> {part}</li>
            <li><span className="font-semibold text-slate-700">Yaygın Kullanım:</span> {commonUse || "—"}</li>
          </ul>
        </section>
      )}
    </form>
  );
}
