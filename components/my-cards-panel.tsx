"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Download, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { CardThumb } from "@/components/use-card-image";
import { WordDetailModal, type WordDetail } from "@/components/word-detail-modal";
import { useLanguage } from "@/components/language-provider";
import { clearHomeCache } from "@/lib/home-cache";
import { clearLearnCache } from "@/lib/learn-cache";
import {
  batteryLevel,
  batteryToneClass,
  compareCardsForList,
  dueStatusLabel,
} from "@/lib/progress-display";
import {
  applyProgressPatches,
  subscribeProgressPatches,
} from "@/lib/progress-live";
import { t } from "@/lib/i18n";

type Card = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
  state: string;
  review_box?: number | null;
  due_at?: string | null;
};

function ProgressBattery({ card }: { card: Card }) {
  const { pct, tone } = batteryLevel(card);
  return (
    <div
      className="mr-0.5 flex h-8 w-1.5 flex-col justify-end overflow-hidden rounded-full bg-slate-100"
      title={`${card.state} · box ${card.review_box ?? 0}`}
      aria-label={`Progress ${pct}%`}
    >
      <div
        className={`w-full rounded-full transition-all duration-300 ${batteryToneClass(tone)}`}
        style={{ height: `${pct}%` }}
      />
    </div>
  );
}

export function MyCardsPanel({ initialCards, onCardsChange }: { initialCards: Card[]; onCardsChange?: (cards: Card[]) => void }) {
  const { language } = useLanguage();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState(initialCards);
  const [menu, setMenu] = useState<string | null>(null);
  const [detail, setDetail] = useState<WordDetail | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setCards(applyProgressPatches(initialCards));
  }, [initialCards]);

  useEffect(() => {
    return subscribeProgressPatches((patch) => {
      setCards((prev) => {
        const next = prev.map((card) =>
          card.id === patch.cardId
            ? {
                ...card,
                state: patch.state,
                review_box: patch.review_box,
                due_at: patch.due_at,
              }
            : card,
        );
        onCardsChange?.(next);
        return next;
      });
    });
  }, [onCardsChange]);

  // Refresh relative due labels (minutes → hours → days) without full reload.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const visible = useMemo(() => {
    const q = query.toLocaleLowerCase();
    return cards
      .filter((card) =>
        `${card.target} ${card.translation || ""} ${card.example || ""}`
          .toLocaleLowerCase()
          .includes(q),
      )
      .slice()
      .sort((a, b) => compareCardsForList(a, b, now));
  }, [cards, query, now]);

  useEffect(() => {
    if (!menu) return;
    function onDoc(event: PointerEvent) {
      const node = event.target as Node;
      const opened = listRef.current?.querySelector(`[data-menu-for="${menu}"]`);
      if (opened && !opened.contains(node)) setMenu(null);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, [menu]);

  function commit(next: Card[]) {
    setCards(next);
    onCardsChange?.(next);
    clearLearnCache();
    clearHomeCache();
  }

  async function reset(id: string) {
    const response = await fetch(`/api/cards/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) });
    if (response.ok) {
      commit(cards.map((item) => item.id === id ? { ...item, state: "NEW", review_box: 0, due_at: null } : item));
      setMenu(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm(t(language, "deleteConfirm"))) return;
    const response = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    if (response.ok) commit(cards.filter((item) => item.id !== id));
    setMenu(null);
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

          <div ref={listRef} className="mt-1.5 rounded-[14px] bg-white shadow-soft">
            {visible.length ? visible.map((card, rowIndex) => {
              const isFirst = rowIndex === 0;
              const isLast = rowIndex === visible.length - 1;
              return (
                <div
                  key={card.id}
                  data-menu-for={card.id}
                  role="button"
                  tabIndex={0}
                  aria-label={card.target}
                  onClick={() => {
                    setMenu(null);
                    setDetail({
                      target: card.target,
                      definition: null,
                      translation: card.translation,
                      usageNote: null,
                      synonyms: [],
                      examples: card.example ? [card.example] : [],
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    setMenu(null);
                    setDetail({
                      target: card.target,
                      definition: null,
                      translation: card.translation,
                      usageNote: null,
                      synonyms: [],
                      examples: card.example ? [card.example] : [],
                    });
                  }}
                  className={`relative flex cursor-pointer items-center gap-2 border-b border-border/70 px-2.5 py-2 last:border-0 transition active:bg-[#F5F7FA] ${isFirst ? "rounded-t-[14px]" : ""} ${isLast ? "rounded-b-[14px]" : ""} ${menu === card.id ? "z-20" : ""}`}
                >
                  <ProgressBattery card={card} />
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-sky-50">
                    <CardThumb
                      target={card.target}
                      stored={card.image_url}
                      meaningHint={card.translation}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="grid grid-cols-[20px_minmax(0,1fr)] items-start gap-x-1">
                      <SpeakButton text={card.target} size={16} className="mt-[0.15em] justify-self-center self-start" />
                      <p className="truncate text-[15px] font-bold leading-5 text-[#222]">{card.target}</p>
                      <span aria-hidden className="h-0" />
                      <p className="truncate text-[14px] font-medium leading-5 text-[#333]">{card.translation || "—"}</p>
                      {card.example ? (
                        <>
                          <SpeakButton text={card.example} size={14} className="mt-[0.2em] justify-self-center self-start" label="Play example" />
                          <p className="prose-sentence line-clamp-3 text-[14px] leading-[1.5] text-[#9E9E9E]">{card.example}</p>
                        </>
                      ) : null}
                      {(() => {
                        const dueLabel = dueStatusLabel(card, language, now);
                        if (!dueLabel) return null;
                        return (
                          <>
                            <span aria-hidden className="h-0" />
                            <p className="mt-0.5 truncate text-[12.5px] font-medium leading-4 text-[#C9A227]">
                              {dueLabel}
                            </p>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Card actions"
                    aria-expanded={menu === card.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      setMenu(menu === card.id ? null : card.id);
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-full text-[#757575] transition active:bg-slate-100"
                  >
                    <MoreVertical size={20} />
                  </button>
                  {menu === card.id && (
                    <div
                      className="absolute right-9 top-9 z-30 w-40 overflow-hidden rounded-xl border border-border bg-white p-1 shadow-[0_8px_24px_rgba(0,0,0,0.14)]"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Link href={`/cards/${card.id}/edit`} onClick={() => setMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-[14px] text-[#333] hover:bg-background">
                        <Pencil size={16} /> {t(language, "edit")}
                      </Link>
                      <button type="button" onClick={() => reset(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] text-[#333] hover:bg-background">
                        <RotateCcw size={16} /> {t(language, "refresh")}
                      </button>
                      <button type="button" onClick={() => remove(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] text-red-600 hover:bg-red-50">
                        <Trash2 size={16} /> {t(language, "delete")}
                      </button>
                    </div>
                  )}
                </div>
              );
            }) : <p className="p-6 text-center text-sm text-muted">{t(language, "noCards")}</p>}
          </div>
        </>
      )}

      <WordDetailModal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        word={detail}
      />
    </section>
  );
}
