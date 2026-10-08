export type RecentKind = "video" | "article" | "course" | "set" | "cards";

export type RecentItem = {
  kind: RecentKind;
  id: string;
  title: string;
  thumb: string;
  meta?: string;
  openedAt: number;
};

const KEY = "wordnest-library-recent-v1";
const CUSTOM_VIDEOS = "wordnest-library-custom-videos-v1";
const CUSTOM_ARTICLES = "wordnest-library-custom-articles-v1";

export type CustomVideo = {
  id: string;
  title: string;
  youtubeId: string;
  duration?: string;
  level?: "easy" | "moderate" | "hard";
  author?: string;
};

export type CustomArticle = {
  id: string;
  title: string;
  url: string;
  readMinutes?: number;
  level?: "easy" | "moderate" | "hard";
  author?: string;
  cover?: string;
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function readRecent(limit = 12): RecentItem[] {
  const items = readJson<RecentItem[]>(KEY, []);
  return items
    .filter((item) => item?.id && item?.kind)
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, limit);
}

export function pushRecent(item: Omit<RecentItem, "openedAt"> & { openedAt?: number }) {
  const prev = readRecent(40);
  const next: RecentItem[] = [
    { ...item, openedAt: item.openedAt || Date.now() },
    ...prev.filter((row) => !(row.kind === item.kind && row.id === item.id)),
  ].slice(0, 40);
  writeJson(KEY, next);
  return next;
}

export function readCustomVideos(): CustomVideo[] {
  return readJson<CustomVideo[]>(CUSTOM_VIDEOS, []);
}

export function saveCustomVideo(video: CustomVideo) {
  const prev = readCustomVideos();
  const next = [video, ...prev.filter((item) => item.id !== video.id)];
  writeJson(CUSTOM_VIDEOS, next);
  return next;
}

export function readCustomArticles(): CustomArticle[] {
  return readJson<CustomArticle[]>(CUSTOM_ARTICLES, []);
}

export function saveCustomArticle(article: CustomArticle) {
  const prev = readCustomArticles();
  const next = [article, ...prev.filter((item) => item.id !== article.id)];
  writeJson(CUSTOM_ARTICLES, next);
  return next;
}

/** Extract YouTube id from full URL or bare id. */
export function parseYoutubeId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.replace("/", "");
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get("v");
    if (v && /^[\w-]{11}$/.test(v)) return v;
    const parts = url.pathname.split("/");
    const embed = parts[parts.indexOf("embed") + 1];
    if (embed && /^[\w-]{11}$/.test(embed)) return embed;
  } catch {
    /* ignore */
  }
  return null;
}
