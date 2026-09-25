export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

const CACHE_PREFIX = "wordnest-img:v9:";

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
  return (scene || "").replace(/\s+/g, " ").trim().length >= 8;
}

function cacheKey(target: string) {
  return target.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

function memoryKey(target: string, scene?: string) {
  return `${cacheKey(target)}|${(scene || "").trim().toLocaleLowerCase("en-US")}`;
}

/**
 * Keep prompts SHORT. Long styled prompts make Pollinations return 500 and the card stays blank.
 * The scene itself is the meaning lock (WordUp-style).
 */
export function buildIllustrationPrompt(
  target: string,
  scene: string,
  meaningHint?: string,
) {
  const cleanScene = scene.replace(/\s+/g, " ").trim().slice(0, 90);
  const meaning = (meaningHint || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const core = cleanScene || `${target.trim()} shown as its everyday meaning`;
  const hint = meaning && !core.toLowerCase().includes(meaning.toLowerCase().slice(0, 12))
    ? `, ${meaning}`
    : "";
  return `${core}${hint}, flat pastel flashcard, white background, no text`.slice(0, 180);
}

/**
 * Illustration ONLY when we have a concrete AI mnemonic scene.
 * Without a scene → generic placeholder (never invent a random image from the word alone).
 */
export function cardImageUrl(target: string, size = 512, scene?: string, meaningHint?: string) {
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;
  if (!hasUsableScene(scene)) return GENERIC_CARD_IMAGE;

  // Always same-origin so the server key is used (client bundles often lack NEXT_PUBLIC_*).
  const params = new URLSearchParams({
    target: target.trim().slice(0, 80),
    size: String(size),
    scene: scene!.trim().slice(0, 160),
  });
  if (meaningHint?.trim()) params.set("meaning", meaningHint.trim().slice(0, 80));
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
  if (/pollinations\.ai/i.test(url) && !/[?&]key=/.test(url)) return false;
  return true;
}

export function resolveCardImage(target: string, scene?: string, meaningHint?: string) {
  if (!target.trim() || isLongPhrase(target) || !hasUsableScene(scene)) {
    return Promise.resolve(GENERIC_CARD_IMAGE);
  }
  const key = memoryKey(target, scene);
  const cached = readCache(key);
  if (isUsableCachedUrl(cached)) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  const url = cardImageUrl(target, 512, scene, meaningHint);
  writeCache(key, url);
  return Promise.resolve(url);
}
