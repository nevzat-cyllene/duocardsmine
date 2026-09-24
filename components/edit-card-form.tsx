"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Folder, ImagePlus, Languages } from "lucide-react";
import type { EnrichedWord } from "@/lib/ai/schemas";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  part_of_speech: string | null;
  usage_note: string | null;
  synonyms: string[] | null;
  image_url: string | null;
};

function splitUsage(note: string | null) {
  if (!note) return { en: "", tr: "" };
  const parts = note.split("\n").map((line) => line.trim()).filter(Boolean);
  return { en: parts[0] || "", tr: parts[1] || parts[0] || "" };
}

export function EditCardForm({ card }: { card: Card }) {
  const router = useRouter();
  const [form, setForm] = useState({
    target: card.target,
    translation: card.translation || "",
    definition: card.definition || "",
    example: card.example || "",
    example_translation: card.example_translation || "",
  });
  const [enriched, setEnriched] = useState<EnrichedWord | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [imageBroken, setImageBroken] = useState(false);

  useEffect(() => {
    const value = form.target.trim();
    if (value.length < 2) return;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/ai/card-enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: value }),
        });
        const data = await response.json();
        if (response.ok) setEnriched(data);
      } catch {
        /* keep saved card data if enrich fails */
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form.target]);

  const usage = useMemo(() => splitUsage(card.usage_note), [card.usage_note]);
  const exampleChips = useMemo(() => {
    const fromAi = enriched?.examples?.map((item) => item.english).filter(Boolean) || [];
    if (fromAi.length) return fromAi.slice(0, 3);
    return form.example ? [form.example] : [];
  }, [enriched, form.example]);

  const meaningTr = enriched?.definitionTurkish || card.definition || usage.tr || `${form.target.trim() || card.target} kelimesinin anlamı henüz eklenmedi.`;
  const part = enriched?.partOfSpeech || card.part_of_speech || "—";
  const commonUse = enriched?.usageNoteTurkish || usage.tr || usage.en || enriched?.usageNote || "Yaygın kullanım notu henüz eklenmedi.";
  const titleWord = form.target.trim() || card.target;

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function chooseExample(english: string, turkish?: string) {
    update("example", english);
    if (turkish) update("example_translation", turkish);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      definition: enriched?.definition || form.definition,
    };
    const response = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      setError("Kart güncellenemedi.");
      setSaving(false);
      return;
    }
    router.push(`/cards/${card.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5 pb-8">
      <div className="relative flex items-start justify-center pt-1">
        <button type="button" aria-label="Klasör" className="absolute left-0 top-1 text-slate-300">
          <Folder size={28} strokeWidth={1.6} />
        </button>
        <div className="relative flex h-[88px] w-[88px] items-center justify-center">
          {card.image_url && !imageBroken ? (
            <div className="relative h-20 w-20 overflow-hidden rounded-2xl bg-slate-100">
              <Image src={card.image_url} alt="" fill sizes="80px" className="object-cover" onError={() => setImageBroken(true)} />
            </div>
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-100 text-slate-300">
              <ImagePlus size={36} strokeWidth={1.5} />
            </div>
          )}
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#00A3E0] text-xl font-light text-white shadow-md">+</span>
        </div>
      </div>

      <label className="block px-1">
        <span className="text-[13px] font-medium text-[#00A3E0]">English</span>
        <div className="mt-1 flex items-end gap-2 border-b-2 border-[#00A3E0] pb-2">
          <input
            value={form.target}
            onChange={(event) => update("target", event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[24px] font-semibold text-slate-800 outline-none"
            required
          />
          <span className="mb-0.5 text-[#00A3E0]"><Languages size={22} /></span>
        </div>
      </label>

      <label className="block px-1">
        <span className="text-[13px] font-medium text-slate-400">Turkish</span>
        <div className="mt-1 flex items-end gap-2 border-b border-slate-200 pb-2">
          <input
            value={form.translation}
            onChange={(event) => update("translation", event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[22px] font-medium text-slate-800 outline-none"
          />
          <span className="mb-0.5 text-slate-300"><Languages size={22} /></span>
        </div>
      </label>

      <label className="block px-1">
        <span className="sr-only">Example of usage</span>
        <textarea
          value={form.example}
          onChange={(event) => update("example", event.target.value)}
          placeholder="Example of usage (English)"
          rows={2}
          className="w-full resize-none border-0 border-b border-slate-200 bg-transparent pb-2 text-[16px] leading-6 text-slate-700 outline-none placeholder:text-slate-400"
        />
      </label>

      <div className="space-y-2 px-1">
        {exampleChips.map((example) => {
          const match = enriched?.examples?.find((item) => item.english === example);
          const selected = form.example === example;
          return (
            <button
              type="button"
              key={example}
              onClick={() => chooseExample(example, match?.turkish)}
              className={`block w-full rounded-xl border px-4 py-3 text-left text-[14px] leading-5 transition ${
                selected
                  ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                  : "border-emerald-300/80 bg-emerald-50/70 text-emerald-700"
              }`}
            >
              {example}
            </button>
          );
        })}
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        disabled={saving}
        className="h-14 w-full rounded-full bg-[#00A3E0] text-base font-bold tracking-wide text-white shadow-md disabled:opacity-50"
      >
        {saving ? "SAVING…" : "SAVE"}
      </button>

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
          <li><span className="font-semibold text-slate-700">Yaygın Kullanım:</span> {commonUse}</li>
        </ul>
      </section>
    </form>
  );
}
