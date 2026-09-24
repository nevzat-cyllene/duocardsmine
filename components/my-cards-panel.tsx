"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Download, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

function imageFor(target: string) { return `https://image.pollinations.ai/prompt/${encodeURIComponent(`clean colorful educational illustration of ${target}, no text`)}`; }
function fallbackImageFor(target: string) { return `https://loremflickr.com/240/240/${encodeURIComponent(target)}`; }

export function MyCardsPanel({ initialCards, onCardsChange }: { initialCards: Card[]; onCardsChange?: (cards: Card[]) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState(initialCards);
  const [menu, setMenu] = useState<string | null>(null);
  useEffect(() => { setCards(initialCards); }, [initialCards]);
  const visible = useMemo(() => cards.filter((card) => `${card.target} ${card.translation || ""} ${card.example || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [cards, query]);

  function commit(next: Card[]) {
    setCards(next);
    onCardsChange?.(next);
  }

  async function reset(id: string) {
    const response = await fetch(`/api/cards/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) });
    if (response.ok) {
      commit(cards.map((item) => item.id === id ? { ...item, state: "NEW" } : item));
      setMenu(null);
      router.refresh();
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Bu kart silinsin mi?")) return;
    const response = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    if (response.ok) commit(cards.filter((item) => item.id !== id));
    setMenu(null);
    router.refresh();
  }

  return (
    <section className="mt-5">
      <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3 shadow-sm">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-2.5 text-left text-[16px]">
          <span className="text-muted">{open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</span>
          <span>My cards</span>
        </button>
        <Link href="/cards/new" aria-label="Add card" className="border-l border-border pl-4 text-accent"><Plus size={26} /></Link>
      </div>

      {open && (
        <>
          <div className="mt-2.5 grid grid-cols-[1fr_1.25fr_auto] gap-2">
            <button type="button" className="flex h-10 items-center justify-between rounded-xl bg-surface px-3 text-left text-[15px] text-muted shadow-sm">
              Progress <ChevronDown size={16} />
            </button>
            <label className="flex h-10 items-center gap-2 rounded-xl bg-surface px-3 text-[15px] text-muted shadow-sm">
              <Search size={17} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="min-w-0 w-full bg-transparent outline-none" />
            </label>
            <button type="button" aria-label="Export cards" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted shadow-sm">
              <Download size={18} />
            </button>
          </div>

          <div className="mt-2 overflow-hidden rounded-2xl bg-surface shadow-sm">
            {visible.length ? visible.map((card) => (
              <div key={card.id} className="relative flex items-center gap-2.5 border-b border-border px-3 py-2 last:border-0">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-sky-50 dark:bg-sky-950">
                  <Image
                    src={card.image_url || imageFor(card.target)}
                    alt={card.target}
                    fill
                    sizes="44px"
                    className="object-cover"
                    onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = fallbackImageFor(card.target); }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <SpeakButton text={card.target} size={17} />
                    <p className="truncate text-[15px] font-bold leading-5">{card.target}</p>
                  </div>
                  <p className="truncate pl-6 text-[13px] leading-4 text-foreground/90">{card.translation || "—"}</p>
                  {card.example && (
                    <div className="mt-0.5 flex items-start gap-1">
                      <SpeakButton text={card.example} size={15} className="mt-0.5" label="Play example" />
                      <p className="line-clamp-1 text-[12px] leading-4 text-muted">{card.example}</p>
                    </div>
                  )}
                </div>
                <button type="button" aria-label="Card actions" onClick={() => setMenu(menu === card.id ? null : card.id)} className="self-center text-muted">
                  <MoreVertical size={20} />
                </button>
                {menu === card.id && (
                  <div className="absolute right-9 top-9 z-10 w-36 overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-lg">
                    <Link href={`/cards/${card.id}/edit`} onClick={() => setMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-background">
                      <Pencil size={15} /> Edit
                    </Link>
                    <button type="button" onClick={() => reset(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background">
                      <RotateCcw size={15} /> Refresh
                    </button>
                    <button type="button" onClick={() => remove(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                      <Trash2 size={15} /> Delete
                    </button>
                  </div>
                )}
              </div>
            )) : <p className="p-6 text-center text-sm text-muted">No cards found.</p>}
          </div>
        </>
      )}
    </section>
  );
}
