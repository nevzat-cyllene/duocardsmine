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

export function isGenericCardImage(url: string | null | undefined) {
  if (!url) return true;
  return url === GENERIC_CARD_IMAGE || url.endsWith("/icons/generic-word.svg");
}

/** Immediate placeholder. Sentences and unresolved words show the bundled art. */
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

async function wikiSearchThumb(query: string) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;
  const response = await fetch(url);
  if (!response.ok) return "";
  const data = await response.json() as {
    query?: { pages?: Record<string, { thumbnail?: { source?: string }; index?: number }> };
  };
  const pages = data.query?.pages;
  if (!pages) return "";
  return Object.values(pages)
    .sort((a, b) => (a.index || 99) - (b.index || 99))
    .find((page) => page.thumbnail?.source)?.thumbnail?.source || "";
}

async function wikiTitleThumb(title: string) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;
  const response = await fetch(url);
  if (!response.ok) return "";
  const data = await response.json() as {
    query?: { pages?: Record<string, { thumbnail?: { source?: string }; missing?: string }> };
  };
  const pages = data.query?.pages;
  if (!pages) return "";
  return Object.values(pages).find((page) => !page.missing && page.thumbnail?.source)?.thumbnail?.source || "";
}

async function commonsThumb(query: string) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=320&format=json&origin=*`;
  const response = await fetch(url);
  if (!response.ok) return "";
  const data = await response.json() as {
    query?: { pages?: Record<string, { imageinfo?: Array<{ thumburl?: string; url?: string }> }> };
  };
  const pages = data.query?.pages;
  if (!pages) return "";
  for (const page of Object.values(pages)) {
    const info = page.imageinfo?.[0];
    const src = info?.thumburl || info?.url || "";
    if (src && /\.(jpe?g|png|webp)/i.test(src)) return src;
  }
  return "";
}

function queryVariants(key: string) {
  const words = key.split(/\s+/).filter(Boolean);
  const variants: string[] = [];
  const push = (value: string) => {
    const clean = value.trim();
    if (clean && !variants.includes(clean)) variants.push(clean);
  };
  push(key);
  push(words.slice(0, 2).join(" "));
  push(words[0] || "");
  if (words.length === 1) {
    push(`${words[0]} language`);
  }
  return variants.filter(Boolean);
}

/** Short words: Wikipedia / Commons thumbnail. Sentences: bundled illustration. */
export function resolveCardImage(target: string) {
  const key = cacheKey(target);
  if (!key || isLongPhrase(target)) return Promise.resolve(GENERIC_CARD_IMAGE);
  const cached = readCache(key);
  if (cached && cached !== GENERIC_CARD_IMAGE) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  return withLimit(async () => {
    const again = readCache(key);
    if (again && again !== GENERIC_CARD_IMAGE) return again;
    try {
      for (const query of queryVariants(key)) {
        const titleHit = await wikiTitleThumb(query);
        if (titleHit) {
          writeCache(key, titleHit);
          return titleHit;
        }
        const searchHit = await wikiSearchThumb(query);
        if (searchHit) {
          writeCache(key, searchHit);
          return searchHit;
        }
        const commonsHit = await commonsThumb(query);
        if (commonsHit) {
          writeCache(key, commonsHit);
          return commonsHit;
        }
      }
      writeCache(key, GENERIC_CARD_IMAGE);
      return GENERIC_CARD_IMAGE;
    } catch {
      memory.set(key, GENERIC_CARD_IMAGE);
      return GENERIC_CARD_IMAGE;
    }
  });
}
