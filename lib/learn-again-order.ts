/**
 * Persist left-swipe ("again") order across app restarts.
 * DB due_at already makes cards eligible; this keeps them near the end of the active set.
 */

import type { LearnCard } from "@/lib/learn-types";

const KEY = "cyllene-learn-again-order-v1";
const TTL_MS = 30 * 60 * 1000;

type AgainStore = { ids: string[]; updatedAt: number };

function readStore(): AgainStore {
  if (typeof window === "undefined") return { ids: [], updatedAt: 0 };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ids: [], updatedAt: 0 };
    const parsed = JSON.parse(raw) as AgainStore;
    if (!parsed || !Array.isArray(parsed.ids)) return { ids: [], updatedAt: 0 };
    if (!parsed.updatedAt || Date.now() - parsed.updatedAt > TTL_MS) {
      window.localStorage.removeItem(KEY);
      return { ids: [], updatedAt: 0 };
    }
    return { ids: parsed.ids.map(String).filter(Boolean), updatedAt: parsed.updatedAt };
  } catch {
    return { ids: [], updatedAt: 0 };
  }
}

function writeStore(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const payload: AgainStore = { ids: [...new Set(ids)].slice(-40), updatedAt: Date.now() };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* quota */
  }
}

/** Record a missed card so rebuilds park it after the rest of the active set. */
export function rememberAgainCard(cardId: string) {
  if (!cardId) return;
  const { ids } = readStore();
  writeStore([...ids.filter((id) => id !== cardId), cardId]);
}

export function forgetAgainCard(cardId: string) {
  if (!cardId) return;
  const { ids } = readStore();
  if (!ids.includes(cardId)) return;
  writeStore(ids.filter((id) => id !== cardId));
}

/** Move remembered again cards to the tail (stable order), keep others in place. */
export function applyAgainOrderTail<T extends { id: string }>(queue: T[]): T[] {
  const { ids } = readStore();
  if (!ids.length || !queue.length) return queue;
  const rank = new Map(ids.map((id, i) => [id, i]));
  const head: T[] = [];
  const tail: T[] = [];
  for (const card of queue) {
    if (rank.has(card.id)) tail.push(card);
    else head.push(card);
  }
  tail.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  return [...head, ...tail];
}

export function applyAgainOrderToLearnCards(queue: LearnCard[]): LearnCard[] {
  return applyAgainOrderTail(queue);
}
