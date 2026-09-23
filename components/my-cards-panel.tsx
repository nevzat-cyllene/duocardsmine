"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Download, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2, Volume2 } from "lucide-react";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

function imageFor(target: string) { return `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target}, no text`)}`; }
function fallbackImageFor(target: string) { return `https://loremflickr.com/240/240/${encodeURIComponent(target)}`; }

export function MyCardsPanel({ initialCards }: { initialCards: Card[] }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState(initialCards);
  const [menu, setMenu] = useState<string | null>(null);
  const visible = useMemo(() => cards.filter((card) => `${card.target} ${card.translation || ""} ${card.example || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [cards, query]);

  function speak(value: string) {
    if (!value || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  async function reset(id: string) {
    const response = await fetch(`/api/cards/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) });
    if (response.ok) { setCards((items) => items.map((item) => item.id === id ? { ...item, state: "NEW" } : item)); setMenu(null); }
  }

  async function remove(id: string) {
    if (!window.confirm("Bu kart silinsin mi?")) return;
    const response = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    if (response.ok) setCards((items) => items.filter((item) => item.id !== id));
    setMenu(null);
  }

  return <section className="mt-5"><div className="flex items-center justify-between rounded-3xl bg-surface px-5 py-4 shadow-sm"><button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-3 text-left text-lg"><span className="text-muted">{open ? <ChevronUp size={22} /> : <ChevronDown size={22} />}</span><span>My cards</span></button><Link href="/cards/new" aria-label="Add card" className="border-l border-border pl-5 text-accent"><Plus size={29} /></Link></div>{open && <><div className="mt-3 grid grid-cols-[1fr_1.25fr_auto] gap-2"><button type="button" className="flex h-14 items-center justify-between rounded-xl bg-surface px-4 text-left text-lg text-muted shadow-sm">Progress <ChevronDown size={18} /></button><label className="flex h-14 items-center gap-2 rounded-xl bg-surface px-4 text-lg text-muted shadow-sm"><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="min-w-0 w-full bg-transparent outline-none" /></label><button type="button" aria-label="Export cards" className="flex h-14 w-14 items-center justify-center rounded-full bg-surface text-muted shadow-sm"><Download size={21} /></button></div><div className="mt-2 overflow-hidden rounded-2xl bg-surface shadow-sm">{visible.length ? visible.map((card) => <div key={card.id} className="relative flex min-h-28 items-center gap-3 border-b border-border px-4 py-3 last:border-0"><div className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-full bg-sky-50 dark:bg-sky-950"><Image src={card.image_url || imageFor(card.target)} alt={card.target} fill sizes="68px" className="object-cover" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }} /></div><div className="min-w-0 flex-1"><div className="flex items-start gap-1"><button type="button" aria-label={`Play ${card.target}`} onClick={() => speak(card.target)} className="mt-0.5 shrink-0 text-sky-400"><Volume2 size={21} /></button><p className="truncate text-[17px] font-bold leading-6">{card.target}</p></div><p className="truncate pl-7 text-[15px] leading-6">{card.translation || "—"}</p>{card.example && <div className="mt-1 flex items-start gap-1"><button type="button" aria-label="Play example" onClick={() => speak(card.example || "")} className="mt-0.5 shrink-0 text-sky-400"><Volume2 size={19} /></button><p className="line-clamp-2 text-[14px] leading-5 text-muted">{card.example}</p></div>}</div><button type="button" aria-label="Card actions" onClick={() => setMenu(menu === card.id ? null : card.id)} className="self-center text-muted"><MoreVertical size={24} /></button>{menu === card.id && <div className="absolute right-10 top-12 z-10 w-36 overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-lg"><Link href={`/cards/${card.id}/edit`} onClick={() => setMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-background"><Pencil size={15} /> Edit</Link><button type="button" onClick={() => reset(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background"><RotateCcw size={15} /> Reset</button><button type="button" onClick={() => remove(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 size={15} /> Delete</button></div>}</div>) : <p className="p-8 text-center text-sm text-muted">No cards found.</p>}</div></>}</section>;
}
