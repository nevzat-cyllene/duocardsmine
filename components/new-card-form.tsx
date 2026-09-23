"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { EnrichedWord } from "@/lib/ai/schemas";

function normalize(value: string) { return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " "); }

export function NewCardForm() {
  const router = useRouter();
  const [target, setTarget] = useState(""); const [translation, setTranslation] = useState(""); const [customExample, setCustomExample] = useState("");
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null); const [selectedExample, setSelectedExample] = useState(0); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState("");

  async function enrich() {
    setError(""); setLoading(true);
    try { const response = await fetch("/api/ai/card-enrich", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "AI yanıt vermedi."); setEnriched(data); setTranslation(data.translation); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "AI yanıt vermedi."); } finally { setLoading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error("Kart eklemek için önce giriş yapmalısın.");
      const normalizedTarget = normalize(target); const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle(); if (existing) throw new Error("Bu kelime zaten kartlarında bulunuyor.");
      const example = customExample.trim() || enriched?.examples[selectedExample]?.english || null; const exampleTranslation = customExample.trim() ? null : enriched?.examples[selectedExample]?.turkish || null;
      const { data: card, error: cardError } = await supabase.from("cards").insert({ user_id: user.id, target: target.trim(), normalized_target: normalizedTarget, translation: translation.trim() || null, definition: enriched?.definition || null, example, example_translation: exampleTranslation, part_of_speech: enriched?.partOfSpeech || null, phonetic: enriched?.phonetic || null, synonyms: enriched?.synonyms || [], collocations: enriched?.collocations || [], usage_note: enriched?.usageNote || null, cefr_level: enriched?.cefrLevel || null }).select("id").single(); if (cardError || !card) throw cardError ?? new Error("Kart oluşturulamadı.");
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: user.id, state: "NEW", review_box: 0 }); if (progressError) { await supabase.from("cards").delete().eq("id", card.id); throw progressError; } router.push(`/cards/${card.id}`); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı."); } finally { setSaving(false); }
  }

  return <form onSubmit={submit} className="app-card space-y-5 p-5">
    <label className="block"><span className="mb-2 block text-sm font-medium">Kelime veya ifade</span><input required value={target} onChange={(event) => setTarget(event.target.value)} placeholder="ör. vendor" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" /></label>
    <button type="button" onClick={enrich} disabled={!target.trim() || loading} className="tap-target w-full border border-accent font-semibold text-accent disabled:opacity-50">{loading ? "AI kelimeyi inceliyor…" : "AI ile kelimeyi doldur"}</button>
    {enriched && <div className="space-y-4 rounded-2xl bg-background p-4"><div><p className="text-2xl font-bold">{enriched.target}</p><p className="mt-1 text-lg text-accent">{translation || enriched.translation}</p><p className="mt-2 text-sm text-muted">{enriched.partOfSpeech} · {enriched.phonetic} · {enriched.cefrLevel}</p></div><label className="block"><span className="mb-2 block text-sm font-medium">Türkçe karşılığı</span><input value={translation} onChange={(event) => setTranslation(event.target.value)} className="h-11 w-full rounded-xl border border-border bg-surface px-3" /></label><div><p className="mb-2 text-sm font-semibold">Bir örnek seç</p><div className="space-y-2">{enriched.examples.map((example, index) => <label key={example.english} className={`block cursor-pointer rounded-xl border p-3 ${selectedExample === index ? "border-accent bg-accent/10" : "border-border"}`}><input type="radio" name="example" checked={selectedExample === index} onChange={() => setSelectedExample(index)} className="mr-2" /> <span className="text-sm font-medium">{example.english}</span><span className="mt-1 block pl-5 text-xs text-muted">{example.turkish}</span></label>)}</div></div><label className="block"><span className="mb-2 block text-sm font-medium">Ya da kendi cümleni yaz</span><textarea value={customExample} onChange={(event) => setCustomExample(event.target.value)} placeholder="Kendi örnek cümlen…" className="min-h-20 w-full rounded-xl border border-border bg-surface p-3 outline-none ring-accent focus:ring-2" /></label><div className="space-y-2 border-t border-border pt-4"><p className="text-sm font-semibold">Anlam ve kullanım</p><p className="text-sm leading-6">{enriched.definition}</p><p className="text-sm leading-6 text-muted">{enriched.definitionTurkish}</p><p className="text-sm leading-6">{enriched.usageNote}</p><p className="text-sm leading-6 text-muted">{enriched.usageNoteTurkish}</p></div></div>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <button disabled={saving || !enriched} type="submit" className="tap-target w-full bg-accent font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Kaydediliyor…" : "Kartı kaydet"}</button>
  </form>;
}
