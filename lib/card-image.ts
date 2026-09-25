export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

const CACHE_PREFIX = "wordnest-img:v5:";

export function isLongPhrase(target: string) {
  const text = target.trim();
  if (!text) return true;
  const words = text.split(/\s+/).filter(Boolean);
  return words.length >= 4 || text.length >= 40;
}

/** Wikipedia / flickr leftovers — never show these. */
export function isJunkImage(url: string | null | undefined) {
  if (!url) return true;
  return /loremflickr\.com|upload\.wikimedia\.org|wikipedia\.org|commons\.wikimedia/i.test(url);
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
  return Boolean(url && /pollinations\.ai/i.test(url));
}

function hasUsableScene(scene?: string | null) {
  const clean = (scene || "").trim();
  return clean.length >= 10;
}

function seedFor(target: string) {
  let hash = 0;
  const key = cacheKey(target);
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return hash % 1_000_000;
}

function cacheKey(target: string) {
  return target.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

/**
 * Only draw when we have a concrete AI scene. Never invent a random image from the word alone.
 */
export function buildIllustrationPrompt(target: string, scene: string) {
  const word = target.trim();
  return [
    "Premium language-learning flashcard illustration, DuoCards style.",
    `Vocabulary: "${word}".`,
    `Draw ONLY this exact scene: ${scene.trim()}.`,
    "Flat vector, soft pastel colors, clean white background, single centered subject,",
    "literal and obvious meaning, calm educational textbook art,",
    "absolutely NO text, NO letters, NO numbers, NO watermark, NO logo, NO collage, NO random objects.",
  ].join(" ");
}

export function pollinationsIllustrationUrl(target: string, scene: string, size = 512) {
  const prompt = buildIllustrationPrompt(target, scene);
  const params = new URLSearchParams({
    width: String(size),
    height: String(size),
    nologo: "true",
    enhance: "true",
    model: "flux",
    seed: String(seedFor(`${target}|${scene}`)),
  });
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`;
}

/**
 * Immediate URL. Without a concrete scene we show the clean generic art —
 * never a random unrelated generation.
 */
export function cardImageUrl(target: string, size = 512, scene?: string) {
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;
  if (!hasUsableScene(scene)) return GENERIC_CARD_IMAGE;
  return pollinationsIllustrationUrl(target, scene!, size);
}

export function cardImageFallback(_target?: string, _size = 768) {
  void _target;
  void _size;
  return GENERIC_CARD_IMAGE;
}

const memory = new Map<string, string>();

function memoryKey(target: string, scene?: string) {
  return `${cacheKey(target)}|${(scene || "").trim().toLocaleLowerCase("en-US")}`;
}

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

/**
 * Short words: illustration ONLY when enrich provided a concrete imageScene.
 * Long sentences / missing scene: bundled generic art.
 */
export function resolveCardImage(target: string, scene?: string) {
  if (!target.trim() || isLongPhrase(target) || !hasUsableScene(scene)) {
    return Promise.resolve(GENERIC_CARD_IMAGE);
  }
  const key = memoryKey(target, scene);
  const cached = readCache(key);
  if (cached && cached !== GENERIC_CARD_IMAGE && !isJunkImage(cached)) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  const url = pollinationsIllustrationUrl(target, scene!);
  writeCache(key, url);
  return Promise.resolve(url);
}
