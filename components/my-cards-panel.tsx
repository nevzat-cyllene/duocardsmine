"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Download, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { cardImageFallback, cardImageUrl } from "@/lib/card-image";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

type Card = { id: string; target: string; translation: string | null; example: string | null; image_url: string | null; created_at: string; state: string };

function batteryColor(state: string) {
  if (state === "LEARNED" || state === "KNOWN") return "bg-learned";
  if (state === "LEARNING") return "bg-practiced";
  return "bg-to-learn";
}

function batteryFill(state: string) {
  if (state === "LEARNED" || state === "KNOWN") return "h-full";
  if (state === "LEARNING") return "h-[66%]";
  return "h-[33%]";
}

export function MyCardsPanel({ initialCards, onCardsChange }: { initialCards: Card[]; onCardsChange?: (cards: Card[]) => void }) {
  const router = useRouter();
  const { language } = useLanguage();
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
    if (!window.confirm(t(language, "deleteConfirm"))) return;
    const response = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    if (response.ok) commit(cards.filter((item) => item.id !== id));
    setMenu(null);
    router.refresh();
  }

  return (
    <section className="mt-3">
      <div className="flex items-center justify-between rounded-[14px] bg-white px-3.5 py-2.5 shadow-soft">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-2 text-left text-[15px] text-foreground">
          <span className="text-muted">{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</span>
          <span>{t(language, "myCards")}</span>
        </button>
        <Link href="/cards/new" aria-label="Add card" className="border-l border-border pl-3.5 text-accent"><Plus size={24} /></Link>
      </div>

      {open && (
        <>
          <div className="mt-2 grid grid-cols-[1fr_1.3fr_auto] gap-1.5">
            <button type="button" className="flex h-9 items-center justify-between rounded-xl bg-white px-3 text-left text-[14px] text-muted shadow-soft">
              {t(language, "progress")} <ChevronDown size={15} />
            </button>
            <label className="flex h-9 items-center gap-2 rounded-xl bg-white px-3 text-[14px] text-muted shadow-soft">
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t(language, "search")} className="min-w-0 w-full bg-transparent outline-none" />
            </label>
            <button type="button" aria-label="Export cards" className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-muted shadow-soft">
              <Download size={17} />
            </button>
          </div>

          <div className="mt-1.5 overflow-hidden rounded-[14px] bg-white shadow-soft">
            {visible.length ? visible.map((card) => (
              <div key={card.id} className="relative flex items-center gap-2 border-b border-border/70 px-2.5 py-1.5 last:border-0">
                <div className={`mr-0.5 flex h-8 w-1.5 flex-col justify-end overflow-hidden rounded-full bg-slate-100`}>
                  <div className={`w-full rounded-full ${batteryColor(card.state)} ${batteryFill(card.state)}`} />
                </div>
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-sky-50">
                  <Image
                    src={card.image_url || cardImageUrl(card.target, 240)}
                    alt={card.target}
                    fill
                    sizes="40px"
                    className="object-cover"
                    onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = cardImageFallback(card.target, 240); }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <SpeakButton text={card.target} size={16} />
                    <p className="truncate text-[14px] font-bold leading-5">{card.target}</p>
                  </div>
                  <p className="truncate pl-5 text-[12px] leading-4 text-[#555]">{card.translation || "—"}</p>
                  {card.example && (
                    <div className="mt-0.5 flex items-start gap-1">
                      <SpeakButton text={card.example} size={14} className="mt-0.5" label="Play example" />
                      <p className="line-clamp-1 text-[11px] leading-4 text-muted">{card.example}</p>
                    </div>
                  )}
                </div>
                <button type="button" aria-label="Card actions" onClick={() => setMenu(menu === card.id ? null : card.id)} className="self-center text-muted">
                  <MoreVertical size={18} />
                </button>
                {menu === card.id && (
                  <div className="absolute right-8 top-8 z-10 w-36 overflow-hidden rounded-xl border border-border bg-white p-1 shadow-lg">
                    <Link href={`/cards/${card.id}/edit`} onClick={() => setMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-background">
                      <Pencil size={15} /> {t(language, "edit")}
                    </Link>
                    <button type="button" onClick={() => reset(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-background">
                      <RotateCcw size={15} /> {t(language, "refresh")}
                    </button>
                    <button type="button" onClick={() => remove(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                      <Trash2 size={15} /> {t(language, "delete")}
                    </button>
                  </div>
                )}
              </div>
            )) : <p className="p-6 text-center text-sm text-muted">{t(language, "noCards")}</p>}
          </div>
        </>
      )}
    </section>
  );
}
