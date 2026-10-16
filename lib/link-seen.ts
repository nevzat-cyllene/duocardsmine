/** Session memory of ORDER sentences/cards already shown — prefer fresh examples next. */

const KEY = "cyllene-order-seen-v2";
const LEGACY_KEY = "cyllene-order-seen-v1";

export type LinkSeenState = {
  /** Card ids used this session (secondary signal). */
  cardIds: string[];
  /** Normalized sentences in play order — oldest first (LRU recycle). */
  sentences: string[];
};

function empty(): LinkSeenState {
  return { cardIds: [], sentences: [] };
}

function migrateLegacy(): LinkSeenState {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.sessionStorage.getItem(LEGACY_KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return empty();
    return { cardIds: parsed.map(String).filter(Boolean), sentences: [] };
  } catch {
    return empty();
  }
}

export function readLinkSeenState(): LinkSeenState {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return migrateLegacy();
    const parsed = JSON.parse(raw) as Partial<LinkSeenState>;
    return {
      cardIds: Array.isArray(parsed.cardIds) ? parsed.cardIds.map(String).filter(Boolean) : [],
      sentences: Array.isArray(parsed.sentences)
        ? parsed.sentences.map(String).filter(Boolean)
        : [],
    };
  } catch {
    return empty();
  }
}

/** @deprecated prefer readLinkSeenState().cardIds */
export function readLinkSeenIds(): string[] {
  return readLinkSeenState().cardIds;
}

export function writeLinkSeenState(state: LinkSeenState) {
  if (typeof window === "undefined") return;
  try {
    const next: LinkSeenState = {
      cardIds: [...new Set(state.cardIds.filter(Boolean))],
      sentences: (() => {
        const seen = new Set<string>();
        const ordered: string[] = [];
        for (const s of state.sentences) {
          if (!s || seen.has(s)) continue;
          seen.add(s);
          ordered.push(s);
        }
        return ordered;
      })(),
    };
    window.sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

/** Append this round’s cards + sentences; returns updated state. */
export function rememberLinkRound(cardIds: string[], sentenceNorms: string[]): LinkSeenState {
  const prev = readLinkSeenState();
  const next: LinkSeenState = {
    cardIds: [...prev.cardIds, ...cardIds],
    sentences: [...prev.sentences, ...sentenceNorms],
  };
  writeLinkSeenState(next);
  return {
    cardIds: [...new Set(next.cardIds)],
    sentences: (() => {
      const seen = new Set<string>();
      const ordered: string[] = [];
      for (const s of next.sentences) {
        if (!s || seen.has(s)) continue;
        seen.add(s);
        ordered.push(s);
      }
      return ordered;
    })(),
  };
}

/** @deprecated prefer rememberLinkRound */
export function rememberLinkSeenIds(ids: string[]) {
  return rememberLinkRound(ids, []).cardIds;
}

export function clearLinkSeenIds() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
}
