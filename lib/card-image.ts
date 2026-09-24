export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

const CACHE_PREFIX = "wordnest-img:v4:";

export function isLongPhrase(target: string) {
  const text = target.trim();
  if (!text) return true;
  const words = text.split(/\s+/).filter(Boolean);
  return words.length >= 4 || text.length >= 40;
}

/** Old junk hosts we never want to keep. Pollinations AI illustrations are intentional. */
export function isJunkImage(url: string | null | undefined) {
  if (!url) return true;
  return /loremflickr\.com/i.test(url);
}

/** @deprecated use isJunkImage — kept so older callers still compile */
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

/** Stable seed so the same word always gets the same illustration. */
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
 * Prompt the image model to DRAW a meaning-illustration for this vocabulary item —
 * not a random photo, not Wikipedia, not text-in-image.
 */
export function buildIllustrationPrompt(target: string, scene?: string) {
  const word = target.trim();
  const sceneLine = (scene || "").trim()
    || `a clear, concrete visual metaphor that teaches what "${word}" means`;
  return [
    "Simple flat educational flashcard illustration",
    `that clearly teaches the English vocabulary "${word}".`,
    `Exact scene to draw: ${sceneLine}.`,
    "Soft pastel colors, clean white background, centered composition,",
    "DuoCards / language-learning textbook style, friendly and literal,",
    "NO text, NO letters, NO words, NO watermark, NO logo, NO UI chrome.",
  ].join(" ");
}

export function pollinationsIllustrationUrl(target: string, scene?: string, size = 512) {
  const prompt = buildIllustrationPrompt(target, scene);
  const params = new URLSearchParams({
    width: String(size),
    height: String(size),
    nologo: "true",
    enhance: "true",
    seed: String(seedFor(target)),
  });
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`;
}

/** Immediate URL for short words (AI illustration). Long phrases stay on the bundled art. */
export function cardImageUrl(target: string, size = 512, scene?: string) {
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;
  return pollinationsIllustrationUrl(target, scene, size);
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
 * Short words / short phrases: AI-drawn meaning illustration (Pollinations).
 * Long sentences: bundled generic art — no forced image.
 * Optional `scene` from enrich (imageScene) makes the drawing match the meaning.
 */
export function resolveCardImage(target: string, scene?: string) {
  const key = memoryKey(target, scene);
  if (!target.trim() || isLongPhrase(target)) return Promise.resolve(GENERIC_CARD_IMAGE);
  const cached = readCache(key);
  if (cached && cached !== GENERIC_CARD_IMAGE && !isJunkImage(cached)) {
    memory.set(key, cached);
    return Promise.resolve(cached);
  }
  const url = pollinationsIllustrationUrl(target, scene);
  writeCache(key, url);
  return Promise.resolve(url);
}
