"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Download, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { SpeakButton } from "@/components/speak-button";
import { CardThumb } from "@/components/use-card-image";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { writeFocusCard } from "@/lib/focus-card";
import { clearLearnCache } from "@/lib/learn-cache";
import { learnCardNavigation } from "@/lib/learn-nav";
import type { LearnCard } from "@/lib/learn-types";
import { removePracticeCacheCard } from "@/lib/practice-cache";
import {
  batteryLevel,
  batteryToneClass,
  dueStatusLabel,
} from "@/lib/progress-display";
import {
  applyProgressPatches,
  subscribeProgressPatches,
} from "@/lib/progress-live";
import { t } from "@/lib/i18n";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import { readLearnOptions } from "@/lib/learn-options";
import { prefetchSpeech, prefetchSpeechQueue } from "@/lib/speech";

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
  study_language?: string | null;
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

function toLearnCard(card: Card): LearnCard {
  return {
    id: card.id,
    target: card.target,
    translation: card.translation,
    definition: null,
    example: card.example,
    example_translation: null,
    phonetic: null,
    image_url: card.image_url,
    synonyms: null,
    usage_note: null,
    progress: {
      state: card.state || "NEW",
      review_box: card.review_box ?? 0,
      due_at: card.due_at ?? null,
    },
  };
}

/** Bottom nav (~64px) + safe area — keep dropdown clear of it. */
const NAV_CLEARANCE = 88;

export function MyCardsPanel({ initialCards, onCardsChange }: { initialCards: Card[]; onCardsChange?: (cards: Card[]) => void }) {
  const router = useRouter();
  const { language, targetLanguage } = useLanguage();
  const { flash } = useSaveToast();
  const accent = readLearnOptions().accent;
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState(initialCards);
  const [menu, setMenu] = useState<string | null>(null);
  const [menuUp, setMenuUp] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Card | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pinOrder, setPinOrder] = useState<string[] | null>(null);
  const [resetFlash, setResetFlash] = useState<string | null>(null);
  const pinTimer = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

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
        queueMicrotask(() => {
          onCardsChange?.(next);
        });
        return next;
      });
    });
  }, [onCardsChange]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const visible = useMemo(() => {
    const q = query.toLocaleLowerCase();
    const filtered = cards.filter((card) =>
      `${card.target} ${card.translation || ""} ${card.example || ""}`
        .toLocaleLowerCase()
        .includes(q),
    );
    if (pinOrder) {
      const rank = new Map(pinOrder.map((id, index) => [id, index]));
      return filtered.slice().sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }
    return filtered.slice().sort((a, b) => {
      const addedAtA = Date.parse(a.created_at) || 0;
      const addedAtB = Date.parse(b.created_at) || 0;
      return addedAtB - addedAtA;
    });
  }, [cards, query, pinOrder]);

  // Prefetch audio for the first visible rows so the first tap is snappy.
  useEffect(() => {
    const slice = visible.slice(0, 8);
    for (const card of slice) {
      const lang = appLangToSpeechLang(card.study_language || targetLanguage || "en", accent);
      void prefetchSpeech(card.target, { lang });
      if (card.example) void prefetchSpeech(card.example, { lang });
    }
    const byLang = new Map<string, string[]>();
    for (const card of slice) {
      const lang = appLangToSpeechLang(card.study_language || targetLanguage || "en", accent);
      const lines = byLang.get(lang) || [];
      lines.push(card.target);
      if (card.example) lines.push(card.example);
      byLang.set(lang, lines);
    }
    for (const [lang, lines] of byLang) {
      void prefetchSpeechQueue(lines.slice(0, 12), { lang });
    }
  }, [visible, targetLanguage, accent]);

  useLayoutEffect(() => {
    if (!menu) {
      setMenuUp(false);
      return;
    }
    const btn = menuBtnRefs.current.get(menu);
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - NAV_CLEARANCE;
    setMenuUp(spaceBelow < 140);
  }, [menu]);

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
  }

  function warmCard(card: Card) {
    writeFocusCard(toLearnCard(card));
    router.prefetch(`/learn?card=${encodeURIComponent(card.id)}`);
  }

  function openCard(card: Card) {
    setMenu(null);
    warmCard(card);
    const href = `/learn?card=${encodeURIComponent(card.id)}`;
    if (learnCardNavigation(window.location.pathname) === "replace") router.replace(href);
    else router.push(href);
  }

  async function reset(id: string) {
    const prev = cards;
    const snapshot = visible.map((item) => item.id);
    setMenu(null);
    setResetFlash(id);
    setPinOrder(snapshot);
    if (pinTimer.current) window.clearTimeout(pinTimer.current);
    pinTimer.current = window.setTimeout(() => {
      setPinOrder(null);
      setResetFlash(null);
      pinTimer.current = null;
    }, 900);
    commit(prev.map((item) => item.id === id ? { ...item, state: "NEW", review_box: 0, due_at: null } : item));
    flash(t(language, "cardRefreshed"));
    try {
      const response = await fetch(`/api/cards/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) });
      if (!response.ok) {
        commit(prev);
        setPinOrder(null);
        setResetFlash(null);
        flash(t(language, "progressResetFailed"));
      }
    } catch {
      commit(prev);
      setPinOrder(null);
      setResetFlash(null);
      flash(t(language, "progressResetFailed"));
    }
  }

  function askRemove(card: Card) {
    setMenu(null);
    setPendingDelete(card);
  }

  async function confirmRemove() {
    const card = pendingDelete;
    if (!card || deleting) return;
    setDeleting(true);
    const prev = cards;
    // Optimistic remove — modal closes instantly; list updates like oil.
    setPendingDelete(null);
    commit(cards.filter((item) => item.id !== card.id));
    removePracticeCacheCard(card.id);
    try {
      const response = await fetch(`/api/cards/${card.id}`, { method: "DELETE" });
      if (!response.ok) {
        commit(prev);
        return;
      }
      flash(t(language, "cardDeleted"));
    } catch {
      commit(prev);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="mt-3">
      <div className="flex items-center justify-between rounded-[14px] bg-white px-3.5 py-2.5 shadow-soft">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-2 text-left text-[15px] text-foreground">
          <span className="text-muted">{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</span>
          <span>{t(language, "myCards")}</span>
        </button>
        <Link
          href="/cards/new"
          prefetch
          aria-label="Add card"
          onPointerDown={() => router.prefetch("/cards/new")}
          className="border-l border-border pl-3.5 text-accent transition active:scale-95"
        >
          <Plus size={24} />
        </Link>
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
                  onPointerDown={() => warmCard(card)}
                  onClick={() => openCard(card)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    openCard(card);
                  }}
                  className={`relative flex cursor-pointer items-center gap-2 border-b border-border/70 px-2.5 py-2 last:border-0 transition active:bg-[#F5F7FA] ${isFirst ? "rounded-t-[14px]" : ""} ${isLast ? "rounded-b-[14px]" : ""} ${menu === card.id ? "z-30" : ""} ${resetFlash === card.id ? "bg-[#F0FDF4]" : ""}`}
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
                      <SpeakButton
                        text={card.target}
                        size={18}
                        lang={appLangToSpeechLang(card.study_language || targetLanguage || "en", accent)}
                        className="mt-[0.15em] justify-self-center self-start"
                      />
                      <p className="truncate text-[15px] font-bold leading-5 text-[#222]">{card.target}</p>
                      <span aria-hidden className="h-0" />
                      <p className="truncate text-[14px] font-medium leading-5 text-[#333]">{card.translation || "—"}</p>
                      {card.example ? (
                        <>
                          <SpeakButton
                            text={card.example}
                            size={18}
                            lang={appLangToSpeechLang(card.study_language || targetLanguage || "en", accent)}
                            className="mt-[0.2em] justify-self-center self-start"
                            label="Play example"
                          />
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
                    ref={(node) => {
                      if (node) menuBtnRefs.current.set(card.id, node);
                      else menuBtnRefs.current.delete(card.id);
                    }}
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
                      className={`absolute right-9 z-40 w-40 overflow-hidden rounded-xl border border-border bg-white p-1 shadow-[0_8px_24px_rgba(0,0,0,0.14)] ${
                        menuUp ? "bottom-9" : "top-9"
                      }`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Link
                        href={`/cards/${card.id}/edit`}
                        prefetch
                        onPointerDown={() => router.prefetch(`/cards/${card.id}/edit`)}
                        onClick={() => setMenu(null)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-[14px] text-[#333] hover:bg-background"
                      >
                        <Pencil size={16} /> {t(language, "edit")}
                      </Link>
                      <button type="button" onClick={() => reset(card.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] text-[#333] hover:bg-background">
                        <RotateCcw size={16} /> {t(language, "refresh")}
                      </button>
                      <button
                        type="button"
                        onClick={() => askRemove(card)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] text-red-600 hover:bg-red-50"
                      >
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

      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0F172A]/25 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-8 backdrop-blur-[2px] sm:items-center sm:pb-8"
          role="presentation"
          onClick={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-card-title"
            aria-describedby="delete-card-body"
            className="w-full max-w-[320px] overflow-hidden rounded-[16px] bg-white shadow-soft"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="px-5 pb-1 pt-5 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                {t(language, "myCards")}
              </p>
              <h2 id="delete-card-title" className="mt-2 text-[17px] font-semibold text-[#1E293B]">
                {t(language, "deleteConfirm")}
              </h2>
              <p className="mt-1.5 truncate text-[14px] font-medium text-[#475569]">
                {pendingDelete.target}
              </p>
              <p id="delete-card-body" className="mt-2 text-[13px] leading-5 text-[#94A3B8]">
                {t(language, "deleteConfirmBody")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 px-4 pb-4 pt-4">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="flex h-11 items-center justify-center rounded-[12px] bg-[#F5F7FA] text-[14px] font-semibold text-[#475569] transition active:scale-[.98] disabled:opacity-50"
              >
                {t(language, "cancel")}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmRemove()}
                className="flex h-11 items-center justify-center gap-1.5 rounded-[12px] bg-[#FEF2F2] text-[14px] font-semibold text-[#B91C1C] transition active:scale-[.98] disabled:opacity-50"
              >
                <Trash2 size={15} strokeWidth={2} />
                {t(language, "delete")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
