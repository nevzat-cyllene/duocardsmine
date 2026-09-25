export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

const CACHE_PREFIX = "wordnest-img:v7:";

export function isLongPhrase(target: string) {
  const text = target.trim();
  if (!text) return true;
  const words = text.split(/\s+/).filter(Boolean);
  return words.length >= 6 || text.length >= 48;
}

/** Wikipedia / flickr leftovers — never show these directly in <img>. */
export function isJunkImage(url: string | null | undefined) {
  if (!url) return true;
  return /loremflickr\.com|upload\.wikimedia\.org|wikipedia\.org|commons\.wikimedia|thumb\.wikimedia/i.test(url);
}

/** @deprecated use isJunkImage */
export function isGeneratedImage(url: string | null | undefined) {
  return isJunkImage(url);
}

export function isGenericCardImage(url: string | null | undefined) {
  if (!url) return true;
  return url === GENERIC_CARD_IMAGE || url.endsWith("/icons/generic-word.svg");
}

export function isAiIllustration(url: string | null | undefined) {
  return Boolean(url && (/pollinations\.ai/i.test(url) || /\/api\/card-image\?/i.test(url)));
}

function hasUsableScene(scene?: string | null) {
  return (scene || "").trim().length >= 8;
}

function cacheKey(target: string) {
  return target.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

function memoryKey(target: string, scene?: string) {
  return `${cacheKey(target)}|${(scene || "").trim().toLocaleLowerCase("en-US")}`;
}

function seedFor(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 1_000_000;
}

/** Keep prompts short — long styled prompts make Pollinations 402/500. */
export function buildIllustrationPrompt(target: string, scene?: string) {
  const cleanScene = (scene || "").replace(/\s+/g, " ").trim().slice(0, 110);
  if (cleanScene.length >= 8) return cleanScene;
  return target.trim().slice(0, 60);
}

function publicPollinationsKey() {
  return (process.env.NEXT_PUBLIC_POLLINATIONS_API_KEY || "").trim();
}

/**
 * Prefer direct Pollinations URL when a publishable key is available (fast, no proxy timeout).
 * Otherwise same-origin /api/card-image redirect proxy.
 */
export function cardImageUrl(target: string, size = 512, scene?: string) {
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;

  const prompt = buildIllustrationPrompt(target, scene);
  const key = publicPollinationsKey();
  if (key) {
    const params = new URLSearchParams({
      width: String(size),
      height: String(size),
      nologo: "true",
      model: "flux",
      seed: String(seedFor(`${cacheKey(target)}|${prompt}`)),
      key,
    });
    return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`;
  }

  const params = new URLSearchParams({
    target: target.trim().slice(0, 80),
    size: String(size),
  });
  const cleanScene = (scene || "").trim().slice(0, 160);
  if (cleanScene) params.set("scene", cleanScene);
  return `/api/card-image?${params.toString()}`;
}

export function pollinationsIllustrationUrl(target: string, scene: string, size = 512) {
  return cardImageUrl(target, size, scene);
}

export function cardImageFallback(_target?: string, _size = 768) {
  void _target;
  void _size;
  return GENERIC_CARD_IMAGE;
}

const memory = new Map<string, string>();

function readCache(key: string) {
  if (memory.has(key)) return memory.get(key) || "";
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(`${CACHE_PREFIX}${key}`) || "";
  } catch {
    return "";
  }
}

function writeCache(key: string, url: string) {
  memory.set(key, url);
  if (typeof window === "undefined" || url === GENERIC_CARD_IMAGE) return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, url);
  } catch {
    /* quota */
  }
}

function isUsableCachedUrl(url: string) {
  if (!url || url === GENERIC_CARD_IMAGE || isJunkImage(url)) return false;
  // Old keyless pollinations URLs fail with 402
  if (/pollinations\.ai/i.test(url) && !/[?&]key=/.test(url)) return false;
  return true;
}

export function resolveCardImage(target: string, scene?: string) {
  if (!target.trim() || isLongPhrase(target)) {
    return Promise.resolve(GENERIC_CARD_IMAGE);
  }
  const key = memoryKey(target, scene);
  const cached = readCache(key);
  if (isUsableCachedUrl(cached)) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  const url = cardImageUrl(target, 512, hasUsableScene(scene) ? scene : undefined);
  writeCache(key, url);
  return Promise.resolve(url);
}
