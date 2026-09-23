"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

function normalize(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " ");
}

export function NewCardForm() {
  const router = useRouter();
  const [target, setTarget] = useState("");
  const [translation, setTranslation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Kart eklemek için önce giriş yapmalısın.");
      const normalizedTarget = normalize(target);
      const { data: existing } = await supabase.from("cards").select("id").eq("user_id", user.id).eq("normalized_target", normalizedTarget).is("deck_id", null).maybeSingle();
      if (existing) throw new Error("Bu kelime zaten kartlarında bulunuyor.");
      const { data: card, error: cardError } = await supabase.from("cards").insert({ user_id: user.id, target: target.trim(), normalized_target: normalizedTarget, translation: translation.trim() || null }).select("id").single();
      if (cardError || !card) throw cardError ?? new Error("Kart oluşturulamadı.");
      const { error: progressError } = await supabase.from("card_progress").insert({ card_id: card.id, user_id: user.id, state: "NEW", review_box: 0 });
      if (progressError) { await supabase.from("cards").delete().eq("id", card.id); throw progressError; }
      router.push("/library"); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Kart oluşturulamadı."); }
    finally { setLoading(false); }
  }

  return <form onSubmit={submit} className="app-card space-y-5 p-5">
    <label className="block"><span className="mb-2 block text-sm font-medium">Kelime veya ifade</span><input required value={target} onChange={(event) => setTarget(event.target.value)} placeholder="ör. overwhelm" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" /></label>
    <label className="block"><span className="mb-2 block text-sm font-medium">Türkçe karşılığı <span className="font-normal text-muted">(isteğe bağlı)</span></span><input value={translation} onChange={(event) => setTranslation(event.target.value)} placeholder="ör. bunaltmak" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" /></label>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <button disabled={loading} type="submit" className="tap-target w-full bg-accent font-semibold text-white disabled:cursor-wait disabled:opacity-60">{loading ? "Kaydediliyor…" : "Kelimeyi kaydet"}</button>
    <p className="text-center text-xs text-muted">Kartın kişisel hesabına kaydedilir. Detaylarını daha sonra zenginleştirebilirsin.</p>
  </form>;
}
