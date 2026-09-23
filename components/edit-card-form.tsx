"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type Card = { id: string; target: string; translation: string | null; definition: string | null; example: string | null; example_translation: string | null };

export function EditCardForm({ card }: { card: Card }) {
  const router = useRouter(); const [form, setForm] = useState({ target: card.target, translation: card.translation || "", definition: card.definition || "", example: card.example || "", example_translation: card.example_translation || "" }); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  function update(key: keyof typeof form, value: string) { setForm((current) => ({ ...current, [key]: value })); }
  async function submit(event: FormEvent) { event.preventDefault(); setSaving(true); setError(""); const response = await fetch(`/api/cards/${card.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); if (!response.ok) { setError("Kart güncellenemedi."); setSaving(false); return; } router.push(`/cards/${card.id}`); router.refresh(); }
  return <form onSubmit={submit} className="space-y-3"><Field label="Kelime" value={form.target} onChange={(value) => update("target", value)} /><Field label="Türkçe karşılığı" value={form.translation} onChange={(value) => update("translation", value)} /><Field label="Tanım" value={form.definition} onChange={(value) => update("definition", value)} area /><Field label="Örnek cümle" value={form.example} onChange={(value) => update("example", value)} area /><Field label="Örnek çevirisi" value={form.example_translation} onChange={(value) => update("example_translation", value)} area />{error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button disabled={saving} className="tap-target h-14 w-full rounded-full bg-accent font-bold text-white disabled:opacity-50">{saving ? "KAYDEDİLİYOR…" : "KAYDET"}</button></form>;
}

function Field({ label, value, onChange, area = false }: { label: string; value: string; onChange: (value: string) => void; area?: boolean }) { return <label className="block rounded-2xl bg-surface px-5 py-4 shadow-sm"><span className="block text-sm text-muted">{label}</span>{area ? <textarea value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-20 w-full resize-none bg-transparent leading-6 outline-none" /> : <input value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 h-8 w-full bg-transparent text-lg outline-none" />}</label>; }
