/** Live SRS patches so home metrics update as soon as each card is reviewed. */

import { readHomeCache, readHomeCacheSync, writeHomeCache } from "@/lib/home-cache";

export type ProgressPatch = {
  cardId: string;
  state: string;
  review_box: number;
  due_at: string | null;
};

const KEY = "cyllene-progress-patches";
export const PROGRESS_EVENT = "wordnest-progress-updated";

type PatchMap = Record<string, ProgressPatch>;

let memory: PatchMap | null = null;

function readAll(): PatchMap {
  if (memory) return memory;
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) {
      memory = {};
      return memory;
    }
    memory = JSON.parse(raw) as PatchMap;
    return memory;
  } catch {
    memory = {};
    return memory;
  }
}

function writeAll(map: PatchMap) {
  memory = map;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* memory still works */
  }
}

export function publishProgressPatch(patch: ProgressPatch) {
  const map = { ...readAll(), [patch.cardId]: patch };
  writeAll(map);
  // Keep home cache in sync — otherwise LEARNING→home still shows stale NEW counts.
  const home = readHomeCacheSync() || readHomeCache();
  if (home?.cards?.length) {
    writeHomeCache({
      ...home,
      cards: home.cards.map((card) =>
        card.id === patch.cardId
          ? {
              ...card,
              state: patch.state,
              review_box: patch.review_box,
              due_at: patch.due_at,
            }
          : card,
      ),
      learn: {
        ...home.learn,
        queue: home.learn.queue.map((card) => card.id === patch.cardId
          ? { ...card, progress: { state: patch.state, review_box: patch.review_box, due_at: patch.due_at } } : card)
          .filter((card) => (home.studyLanguage || "en") !== "en" || card.id !== patch.cardId
            || (patch.state !== "KNOWN" && (!patch.due_at || Date.parse(patch.due_at) <= Date.now()))),
      },
      fetchedAt: Date.now(),
    });
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: patch }));
  }
}

export function applyProgressPatches<
  T extends {
    id: string;
    state?: string | null;
    review_box?: number | null;
    due_at?: string | null;
    progress?: {
      state: string;
      review_box: number;
      due_at: string | null;
    } | null;
  },
>(cards: T[]): T[] {
  const map = readAll();
  if (!Object.keys(map).length) return cards;
  return cards.map((card) => {
    const patch = map[card.id];
    if (!patch) return card;
    const next = {
      ...card,
      state: patch.state,
      review_box: patch.review_box,
      due_at: patch.due_at,
    };
    if ("progress" in card) {
      return {
        ...next,
        progress: {
          state: patch.state,
          review_box: patch.review_box,
          due_at: patch.due_at,
        },
      };
    }
    return next;
  });
}

export function subscribeProgressPatches(
  onPatch: (patch: ProgressPatch) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;
  function handler(event: Event) {
    const detail = (event as CustomEvent<ProgressPatch>).detail;
    if (detail?.cardId) onPatch(detail);
  }
  window.addEventListener(PROGRESS_EVENT, handler);
  return () => window.removeEventListener(PROGRESS_EVENT, handler);
}
