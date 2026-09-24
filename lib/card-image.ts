export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

export function isLongPhrase(target: string) {
  const text = target.trim();
  if (!text) return true;
  const words = text.split(/\s+/).filter(Boolean);
  return words.length >= 4 || text.length >= 40;
}

export function isGeneratedImage(url: string | null | undefined) {
  if (!url) return true;
  return /pollinations\.ai|loremflickr\.com/i.test(url);
}

/** Immediate URL. Sentences use the bundled illustration; short words resolve later. */
export function cardImageUrl(target: string, _size = 768) {
  void _size;
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;
  return GENERIC_CARD_IMAGE;
}

export function cardImageFallback(_target?: string, _size = 768) {
  void _target;
  void _size;
  return GENERIC_CARD_IMAGE;
}

const memory = new Map<string, string>();
let active = 0;
const waiters: Array<() => void> = [];

function withLimit<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          active -= 1;
          const next = waiters.shift();
          if (next) next();
        });
    };
    if (active >= 3) waiters.push(run);
    else run();
  });
}

function cacheKey(target: string) {
  return target.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

function readCache(key: string) {
  if (memory.has(key)) return memory.get(key) || GENERIC_CARD_IMAGE;
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(`wordnest-img:${key}`) || "";
  } catch {
    return "";
  }
}

function writeCache(key: string, url: string) {
  memory.set(key, url);
  if (typeof window === "undefined" || url === GENERIC_CARD_IMAGE) return;
  try {
    window.localStorage.setItem(`wordnest-img:${key}`, url);
  } catch {
    /* quota */
  }
}

async function wikiThumb(query: string) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;
  const response = await fetch(url);
  if (!response.ok) return "";
  const data = await response.json() as {
    query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
  };
  const pages = data.query?.pages;
  if (!pages) return "";
  return Object.values(pages).find((page) => page.thumbnail?.source)?.thumbnail?.source || "";
}

/** Short words: a real Wikipedia thumbnail. Sentences: bundled illustration. */
export function resolveCardImage(target: string) {
  const key = cacheKey(target);
  if (!key || isLongPhrase(target)) return Promise.resolve(GENERIC_CARD_IMAGE);
  const cached = readCache(key);
  if (cached) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  return withLimit(async () => {
    const again = readCache(key);
    if (again) return again;
    try {
      const query = key.split(/\s+/).slice(0, 3).join(" ");
      const thumb = await wikiThumb(query);
      const result = thumb || GENERIC_CARD_IMAGE;
      writeCache(key, result);
      return result;
    } catch {
      memory.set(key, GENERIC_CARD_IMAGE);
      return GENERIC_CARD_IMAGE;
    }
  });
}
