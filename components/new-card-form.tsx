"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import type { EnrichedWord } from "@/lib/ai/schemas";

function normalize(value: string) { return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " "); }

export function NewCardForm() {
  const router = useRouter(); const { language } = useLanguage(); const tr = language === "tr";
  const [target, setTarget] = useState(""); const [translation, setTranslation] = useState(""); const translationEdited = useRef(false); const [sentence, setSentence] = useState("");
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null); const [selectedExample, setSelectedExample] = useState(0); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState("");

  useEffect(() => {
    const value = target.trim();
    if (value.length < 2) { setEnriched(null); setLoading(false); return; }
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      try { const response = await fetch("/api/ai/card-enrich", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target: value }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "AI yanıt vermedi."); setEnriched(data); setSelectedExample(0); setSentence(data.examples?.[0]?.english || ""); if (!translationEdited.current) setTranslation(data.translation || ""); }
      catch (caught) { setError(caught instanceof Error ? caught.message : "AI yanıt vermedi."); }
      finally { setLoading(false); }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [target]);

  function chooseExample(index: number) { setSelectedExample(index); setSentence(enriched?.examples[index]?.english || ""); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error(tr ? "Kart eklemek için giriş yapmalısın." : "Sign in before adding a card.");
      const normalizedTarget = normalize(target); const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle(); if (existing) throw new Error(tr ? "Bu kelime zaten kartlarında bulunuyor." : "This word is already in your cards.");
      const exampleTranslation = enriched?.examples[selectedExample]?.english === sentence ? enriched.examples[selectedExample].turkish : null;
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target.trim()}, simple language learning flashcard visual, no text, soft blue background`)}`;
      const cardPayload = { user_id: user.id, target: target.trim(), normalized_target: normalizedTarget, translation: translation.trim() || null, definition: enriched?.definition || null, example: sentence.trim() || null, example_translation: exampleTranslation, part_of_speech: enriched?.partOfSpeech || null, phonetic: enriched?.phonetic || null, synonyms: enriched?.synonyms || [], collocations: enriched?.collocations || [], usage_note: `${enriched?.usageNote || ""}\n${enriched?.usageNoteTurkish || ""}`.trim() || null, cefr_level: enriched?.cefrLevel || null, image_url: imageUrl };
      let { data: card, error: cardError } = await supabase.from("cards").insert(cardPayload).select("id").single();
      if (cardError && /image_url|schema cache|column/i.test(cardError.message)) {
        const legacyPayload = Object.fromEntries(Object.entries(cardPayload).filter(([key]) => key !== "image_url"));
        const legacyInsert = await supabase.from("cards").insert(legacyPayload).select("id").single();
        card = legacyInsert.data;
        cardError = legacyInsert.error;
      }
      if (cardError || !card) throw cardError ?? new Error(tr ? "Kart oluşturulamadı." : "Card could not be created.");
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: user.id, state: "NEW", review_box: 0 }); if (progressError) { await supabase.from("cards").delete().eq("id", card.id); throw progressError; } router.push("/learn"); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı."); } finally { setSaving(false); }
  }

  return <form onSubmit={submit} className="space-y-3">
    <label className="block rounded-2xl bg-surface px-5 py-4 shadow-sm"><span className="block text-[15px] text-muted">{tr ? "İngilizce" : "English"}</span><input required autoFocus value={target} onChange={(event) => setTarget(event.target.value)} placeholder="vendor" className="mt-1 w-full bg-transparent text-[22px] font-medium outline-none placeholder:text-muted/50" /></label>
    {loading && <div className="rounded-2xl bg-surface px-5 py-4 text-sm text-muted shadow-sm"><span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-accent" /> {tr ? "Kelime anlamı ve örnekler hazırlanıyor…" : "Preparing meaning and examples…"}</div>}
    {enriched && <>
      <label className="block rounded-2xl bg-surface px-5 py-4 shadow-sm"><span className="block text-[15px] text-muted">{tr ? "Türkçe" : "Turkish"}</span><input value={translation} onChange={(event) => { translationEdited.current = true; setTranslation(event.target.value); }} className="mt-1 w-full bg-transparent text-[22px] font-medium outline-none" /></label>
      <label className="block rounded-2xl bg-surface px-5 py-4 shadow-sm"><span className="block text-[15px] text-muted">{tr ? "Kullanım örneği (İngilizce)" : "Example of usage (English)"}</span><textarea value={sentence} onChange={(event) => setSentence(event.target.value)} className="mt-2 min-h-20 w-full resize-none bg-transparent text-[17px] leading-7 outline-none" /></label>
      <div className="space-y-2">{enriched.examples.slice(0, 3).map((example, index) => <button type="button" key={`${example.english}-${index}`} onClick={() => chooseExample(index)} className={`block w-full rounded-xl border px-4 py-3 text-left text-[15px] leading-5 transition ${selectedExample === index && sentence === example.english ? "border-green-300 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-200" : "border-green-200 bg-green-50/60 text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200"}`}><span className="block">{example.english}</span><span className="mt-1 block text-xs text-green-700/70 dark:text-green-200/70">{example.turkish}</span></button>)}</div>
      <section className="rounded-2xl bg-surface px-5 py-5 shadow-sm"><h2 className="text-[17px] font-semibold">{tr ? "Sözlük anlamı ve kullanım" : "Dictionary meaning and usage"}</h2><p className="mt-3 text-[15px] leading-6">{enriched.definition}</p><p className="mt-2 text-[15px] leading-6 text-muted">{enriched.definitionTurkish}</p><div className="my-4 h-px bg-border" /><p className="text-[15px] leading-6">{enriched.usageNote}</p><p className="mt-2 text-[15px] leading-6 text-muted">{enriched.usageNoteTurkish}</p></section>
    </>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <button disabled={saving || !enriched || loading} type="submit" className="tap-target mt-2 h-14 w-full rounded-full bg-accent text-base font-bold tracking-wide text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-50">{saving ? (tr ? "KAYDEDİLİYOR…" : "SAVING…") : (tr ? "KAYDET" : "SAVE")}</button>
  </form>;
}
