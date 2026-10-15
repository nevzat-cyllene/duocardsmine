/** Session memory of ORDER cards already shown — expands toward distant words next. */

const KEY = "cyllene-order-seen-v1";

export function readLinkSeenIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(String).filter(Boolean);
  } catch {
    return [];
  }
}

export function writeLinkSeenIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const unique = [...new Set(ids.filter(Boolean))];
    window.sessionStorage.setItem(KEY, JSON.stringify(unique));
  } catch {
    /* ignore */
  }
}

export function rememberLinkSeenIds(ids: string[]) {
  const next = [...readLinkSeenIds(), ...ids];
  writeLinkSeenIds(next);
  return [...new Set(next)];
}

export function clearLinkSeenIds() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
