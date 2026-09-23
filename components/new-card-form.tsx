"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { EnrichedWord } from "@/lib/ai/schemas";

function normalize(value: string) { return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " "); }

export function NewCardForm() {
  const router = useRouter();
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
      const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error("Kart eklemek için önce giriş yapmalısın.");
      const normalizedTarget = normalize(target); const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle(); if (existing) throw new Error("Bu kelime zaten kartlarında bulunuyor.");
      const exampleTranslation = enriched?.examples[selectedExample]?.english === sentence ? enriched.examples[selectedExample].turkish : null;
      const { data: card, error: cardError } = await supabase.from("cards").insert({ user_id: user.id, target: target.trim(), normalized_target: normalizedTarget, translation: translation.trim() || null, definition: enriched?.definition || null, example: sentence.trim() || null, example_translation: exampleTranslation, part_of_speech: enriched?.partOfSpeech || null, phonetic: enriched?.phonetic || null, synonyms: enriched?.synonyms || [], collocations: enriched?.collocations || [], usage_note: `${enriched?.usageNote || ""}\n${enriched?.usageNoteTurkish || ""}`.trim() || null, cefr_level: enriched?.cefrLevel || null }).select("id").single(); if (cardError || !card) throw cardError ?? new Error("Kart oluşturulamadı.");
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: user.id, state: "NEW", review_box: 0 }); if (progressError) { await supabase.from("cards").delete().eq("id", card.id); throw progressError; } router.push(`/cards/${card.id}`); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı."); } finally { setSaving(false); }
  }

  return <form onSubmit={submit} className="app-card space-y-5 p-5">
    <label className="block"><span className="mb-2 block text-sm font-medium">Kelime veya ifade</span><input required autoFocus value={target} onChange={(event) => setTarget(event.target.value)} placeholder="ör. vendor" className="h-12 w-full rounded-2xl border border-border bg-background px-4 text-lg outline-none ring-accent focus:ring-2" /></label>
    <div className="flex min-h-6 items-center text-xs text-muted">{loading && <><span className="mr-2 h-2 w-2 animate-pulse rounded-full bg-accent" /> Kelime anlamı, kullanım ve örnekler hazırlanıyor…</>}{!loading && enriched && <><span className="mr-2 h-2 w-2 rounded-full bg-green-500" /> Kelime kullanıma hazır</>}</div>
    {enriched && <div className="space-y-5 rounded-2xl bg-background p-4"><div><p className="text-2xl font-bold">{enriched.target}</p><p className="mt-1 text-lg text-accent">{translation || enriched.translation}</p><p className="mt-2 text-sm text-muted">{enriched.partOfSpeech} · {enriched.phonetic} · {enriched.cefrLevel}</p></div><label className="block"><span className="mb-2 block text-sm font-semibold">Türkçe karşılığı</span><input value={translation} onChange={(event) => { translationEdited.current = true; setTranslation(event.target.value); }} className="h-11 w-full rounded-xl border border-border bg-surface px-3" /></label><label className="block"><span className="mb-2 block text-sm font-semibold">Örnek cümle</span><textarea value={sentence} onChange={(event) => setSentence(event.target.value)} className="min-h-24 w-full rounded-xl border border-accent bg-surface p-3 text-[15px] leading-6 outline-none ring-accent focus:ring-2" /></label><div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Diğer doğal örnekler</p><div className="space-y-2">{enriched.examples.map((example, index) => <button type="button" key={example.english} onClick={() => chooseExample(index)} className={`block w-full rounded-xl border p-3 text-left transition ${selectedExample === index && sentence === example.english ? "border-accent bg-accent/10" : "border-border bg-surface"}`}><span className="block text-sm font-medium">{example.english}</span><span className="mt-1 block text-xs text-muted">{example.turkish}</span></button>)}</div></div><div className="space-y-3 border-t border-border pt-4"><p className="text-sm font-semibold">Sözlük anlamı ve kullanım</p><div><p className="text-sm leading-6">{enriched.definition}</p><p className="mt-1 text-sm leading-6 text-muted">{enriched.definitionTurkish}</p></div><div><p className="text-sm leading-6">{enriched.usageNote}</p><p className="mt-1 text-sm leading-6 text-muted">{enriched.usageNoteTurkish}</p></div><div className="flex flex-wrap gap-2">{enriched.synonyms.map((item) => <span key={item} className="rounded-full bg-accent/10 px-3 py-1 text-xs text-accent">{item}</span>)}</div></div></div>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <button disabled={saving || !enriched || loading} type="submit" className="tap-target w-full bg-accent font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Kaydediliyor…" : "KARTI KAYDET"}</button>
  </form>;
}
