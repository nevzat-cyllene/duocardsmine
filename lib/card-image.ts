export const GENERIC_CARD_IMAGE = "/icons/generic-word.svg";

const CACHE_PREFIX = "wordnest-img:v10:";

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

/** Map native glosses that collide with English (TR fare≠ticket) to a concrete EN image lock. */
const MEANING_IMAGE_EN: Record<string, string> = {
  fare: "mouse",
  sıçan: "mouse",
  mouse: "mouse",
  rat: "rat",
  kalem: "pencil",
  pencil: "pencil",
  kağıt: "sheet of paper",
  kagit: "sheet of paper",
  paper: "sheet of paper",
  kitap: "book",
  book: "book",
  mobilya: "furniture",
  furniture: "furniture",
  masa: "table",
  sandalye: "chair",
  top: "ball",
  ball: "ball",
  kedi: "cat",
  köpek: "dog",
};

function concreteMeaningForImage(meaningHint?: string | null) {
  const raw = (meaningHint || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const first = raw.split(/[,;/|–—-]/)[0]?.trim() || raw;
  const key = first.toLocaleLowerCase("tr-TR");
  if (MEANING_IMAGE_EN[key]) return MEANING_IMAGE_EN[key];
  // Prefer a short English-looking token if the gloss already is EN.
  if (/^[a-z][a-z\s-]{1,40}$/i.test(first) && !/[çğıöşüîêû]/i.test(first)) {
    return first.slice(0, 40);
  }
  return first.slice(0, 40);
}

/**
 * Keep prompts SHORT. Long styled prompts make Pollinations return 500 and the card stays blank.
 * Prefer concrete meaning (gloss) over bare study headword so KU "mışk" still paints a mouse.
 */
export function buildIllustrationPrompt(
  target: string,
  scene: string,
  meaningHint?: string,
) {
  const cleanScene = scene.replace(/\s+/g, " ").trim().slice(0, 90);
  const meaning = concreteMeaningForImage(meaningHint);
  const core = cleanScene
    || (meaning ? `simple illustration of a ${meaning}` : `${target.trim()} shown as its everyday meaning`);
  const hint = meaning && !core.toLowerCase().includes(meaning.toLowerCase().slice(0, 12))
    ? `, ${meaning}`
    : "";
  return `${core}${hint}, flat pastel flashcard, white background, no text`.slice(0, 180);
}

/**
 * Prefer AI mnemonic scene; else lock the illustration to the learner gloss / English meaning.
 * Never invent from a bare non-English headword alone (that produced nonsense).
 */
export function cardImageUrl(target: string, size = 512, scene?: string, meaningHint?: string) {
  if (!target.trim() || isLongPhrase(target)) return GENERIC_CARD_IMAGE;
  const meaning = concreteMeaningForImage(meaningHint);
  const sceneText = hasUsableScene(scene)
    ? scene!.trim()
    : meaning
      ? `simple educational illustration of a ${meaning}, white background`
      : `${target.trim()} everyday meaning`;

  const params = new URLSearchParams({
    target: target.trim().slice(0, 80),
    size: String(size),
    scene: sceneText.slice(0, 160),
  });
  if (meaning) params.set("meaning", meaning.slice(0, 80));
  else if (meaningHint?.trim()) params.set("meaning", meaningHint.trim().slice(0, 80));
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
  if (!target.trim() || isLongPhrase(target)) {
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
