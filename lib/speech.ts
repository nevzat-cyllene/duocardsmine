import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let currentAudio: HTMLAudioElement | null = null;
let unlockAudio: HTMLAudioElement | null = null;
let speakToken = 0;
let audioUnlocked = false;

const audioUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const MAX_AUDIO_CACHE = 80;
const SPEECH_VERSION = "v14-andrew";
const FETCH_TIMEOUT_MS = 12_000;
const BRIDGE_WAIT_MS = 450;
const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function normLang(lang: string) {
  return (lang || "").toLowerCase().replace(/_/g, "-");
}

function isUsLocale(lang: string) {
  const value = normLang(lang);
  return value.startsWith("en-us") || value === "en";
}

function isUkLocale(lang: string) {
  const value = normLang(lang);
  return value.startsWith("en-gb") || value.startsWith("en-uk");
}

function isClearlyFemale(voice: SpeechSynthesisVoice) {
  const name = voice.name.toLowerCase();
  return (
    /\bfemale\b/.test(name) ||
    /\bwoman\b/.test(name) ||
    /\bgirl\b/.test(name) ||
    /(zira|samantha|susan|hazel|libby|sonia|serena|kate|kimberly|kendra|nicole|salli|joanna|amy|emma|aria|jenny|sara|ivy|michelle|linda|heather|karen|moira|tessa|fiona|veena|raveena)/.test(name)
  );
}

function isClearlyMale(voice: SpeechSynthesisVoice) {
  const name = voice.name.toLowerCase();
  return (
    /\bmale\b/.test(name) ||
    /(andrew|guy|davis|christopher|eric|tony|steffan|ryan|thomas|george|roger|daniel|david|mark|james|alex|fred|microsoft david|google us english male|google uk english male)/.test(name)
  );
}

function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = normLang(voice.lang);
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 100;
    else if (lang === "en") score += 20;
    else if (isUkLocale(lang) || lang.startsWith("en-au")) score -= 120;
  } else {
    if (isUkLocale(lang)) score += 100;
    else if (lang === "en") score += 20;
    else if (lang.startsWith("en-us")) score -= 120;
  }

  const matureMale =
    accent === "US"
      ? ["andrew", "guy", "davis", "christopher", "eric", "tony", "steffan", "google us english male", "microsoft david", "alex", "mark", "david"]
      : ["ryan", "thomas", "george", "roger", "daniel", "google uk english male", "microsoft george"];

  for (const hint of matureMale) {
    if (name.includes(hint)) {
      score += 140;
      break;
    }
  }
  if (isClearlyMale(voice)) score += 80;
  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 40;

  const avoid = [
    "justin", "kevin", "ivy", "joey", "salli", "joanna", "amy", "emma",
    "aria", "jenny", "sara", "zira", "samantha", "susan", "hazel",
    "libby", "sonia", "serena", "kate", "kimberly", "kendra", "nicole",
    "female", "woman", "girl", "child", "michelle", "linda",
  ];
  for (const hint of avoid) {
    if (name.includes(hint)) {
      score -= 200;
      break;
    }
  }
  if (isClearlyFemale(voice)) score -= 250;
  return score;
}

function pickVoice(accent: Accent): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  if (cachedVoice !== undefined && cachedAccent === accent) return cachedVoice;
  const all = window.speechSynthesis.getVoices().filter((voice) => normLang(voice.lang).startsWith("en"));
  if (!all.length) {
    cachedVoice = null;
    cachedAccent = accent;
    return null;
  }
  const preferred = all.filter((voice) => (accent === "US" ? isUsLocale(voice.lang) : isUkLocale(voice.lang)));
  const pool = preferred.length ? preferred : all;
  const ranked = [...pool].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
  const male = ranked.filter((voice) => isClearlyMale(voice));
  const withoutFemale = ranked.filter((voice) => !isClearlyFemale(voice));
  // Prefer an explicit male voice. If the OS only has female English voices, stay silent
  // rather than speaking with Zira — Andrew will replace when the fetch lands.
  cachedVoice = male[0] || withoutFemale[0] || null;
  cachedAccent = accent;
  return cachedVoice;
}

function ensureVoicesLoaded() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (window.speechSynthesis.getVoices().length) return;
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    cachedVoice = undefined;
    cachedAccent = null;
  }, { once: true });
}

if (typeof window !== "undefined") ensureVoicesLoaded();

export function clearSpeechVoiceCache() {
  cachedVoice = undefined;
  cachedAccent = null;
}

export function listEnglishVoices(accent?: Accent) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  ensureVoicesLoaded();
  const voices = window.speechSynthesis.getVoices().filter((voice) => normLang(voice.lang).startsWith("en"));
  if (!accent) return voices;
  return [...voices].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
}

export function spokenText(value: string) {
  return value.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

export function unlockSpeech() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.resume(); } catch { /* ignore */ }
  }
  if (audioUnlocked) return;
  if (!unlockAudio) {
    unlockAudio = new Audio(SILENT_WAV);
    unlockAudio.preload = "auto";
  }
  unlockAudio.muted = true;
  void unlockAudio.play().then(() => {
    unlockAudio?.pause();
    if (unlockAudio) {
      unlockAudio.muted = false;
      unlockAudio.currentTime = 0;
    }
    audioUnlocked = true;
  }).catch(() => {
    if (unlockAudio) unlockAudio.muted = false;
    audioUnlocked = true;
  });
}

function stopAll() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    try { currentAudio.src = ""; } catch { /* ignore */ }
    currentAudio = null;
  }
}

function speakBrowserFallback(value: string, options?: { lang?: string; rate?: number }, accent?: Accent) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  ensureVoicesLoaded();
  const settings = readLearnOptions();
  const resolved = accent ?? (settings.accent === "UK" ? "UK" : "US");
  const voice = pickVoice(resolved);
  // Never start Zira/female as the bridge. Prefer silence until Andrew if no male OS voice.
  if (!voice || isClearlyFemale(voice)) return false;

  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || accentToLang(resolved);
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
  utterance.pitch = 0.85;
  utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  return true;
}

function playbackRate(options?: { rate?: number }) {
  const settings = readLearnOptions();
  const requested = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  const scaled = requested / 0.92;
  return Math.min(1.25, Math.max(0.5, Math.round(scaled * 100) / 100));
}

function playBlobUrl(
  url: string,
  token: number,
  value: string,
  options?: { lang?: string; rate?: number },
  accent?: Accent,
) {
  const audio = new Audio(url);
  audio.preload = "auto";
  audio.playbackRate = playbackRate(options);
  currentAudio = audio;
  audio.onended = () => {
    if (currentAudio === audio) currentAudio = null;
  };
  audio.onerror = () => {
    if (currentAudio === audio) currentAudio = null;
    if (token === speakToken) speakBrowserFallback(value, options, accent);
  };
  void audio.play().catch(() => {
    if (token === speakToken) speakBrowserFallback(value, options, accent);
  });
}

function rememberAudioUrl(key: string, url: string) {
  if (audioUrlCache.has(key)) {
    const old = audioUrlCache.get(key);
    if (old && old !== url) URL.revokeObjectURL(old);
  }
  audioUrlCache.set(key, url);
  while (audioUrlCache.size > MAX_AUDIO_CACHE) {
    const first = audioUrlCache.keys().next().value;
    if (!first) break;
    const stale = audioUrlCache.get(first);
    audioUrlCache.delete(first);
    if (stale) URL.revokeObjectURL(stale);
  }
}

function resolveAccent(options?: { lang?: string }): Accent {
  const settings = readLearnOptions();
  const lang = (options?.lang || "").toLowerCase();
  if (lang.startsWith("en-gb") || lang.startsWith("en-uk")) return "UK";
  if (lang.startsWith("en-us")) return "US";
  return settings.accent === "UK" ? "UK" : "US";
}

function cacheKeyFor(value: string, accent: Accent) {
  return `${SPEECH_VERSION}|${accent}|${value}`;
}

function speechUrl(value: string, accent: Accent) {
  const params = new URLSearchParams({ text: value, accent, v: SPEECH_VERSION });
  return `/api/speech?${params.toString()}`;
}

function isAudioBlob(blob: Blob, contentType: string) {
  if (blob.size < 400) return false;
  const type = (contentType || blob.type || "").toLowerCase();
  if (type.includes("audio") || type.includes("mpeg") || type.includes("octet-stream")) return true;
  return blob.size >= 800;
}

async function fetchNeuralUrl(value: string, accent: Accent): Promise<string | null> {
  const key = cacheKeyFor(value, accent);
  const hit = audioUrlCache.get(key);
  if (hit) return hit;

  const existing = inflight.get(key);
  if (existing) return existing;

  const work = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(speechUrl(value, accent), {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const contentType = response.headers.get("content-type") || "";
      const blob = await response.blob();
      if (!isAudioBlob(blob, contentType)) return null;
      const url = URL.createObjectURL(blob);
      rememberAudioUrl(key, url);
      return url;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
      inflight.delete(key);
    }
  })();

  inflight.set(key, work);
  return work;
}

export function prefetchSpeech(rawValue: string, options?: { lang?: string }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return Promise.resolve(null);
  const settings = readLearnOptions();
  if (!settings.sound) return Promise.resolve(null);
  return fetchNeuralUrl(value, resolveAccent(options));
}

export async function prefetchSpeechQueue(rawValues: string[], options?: { lang?: string }) {
  const unique = [...new Set(rawValues.map(spokenText).filter(Boolean))];
  if (!unique.length) return;
  await prefetchSpeech(unique[0], options);
  void Promise.all(unique.slice(1).map((value) => prefetchSpeech(value, options)));
}

/**
 * Cache hit → Andrew instantly.
 * Miss → fetch Andrew; after ~450ms start male OS bridge (never Zira).
 * When Andrew lands, stop bridge and play neural.
 * If Andrew fails → keep male bridge, or last-resort male speak.
 */
export function speakText(
  rawValue: string,
  options?: { lang?: string; rate?: number; force?: boolean; auto?: boolean },
) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (options?.auto && !settings.sound && !options.force) return;
  if (!settings.sound && !options?.force) return;

  unlockSpeech();
  stopAll();
  const token = ++speakToken;
  const accent = resolveAccent(options);
  const cached = audioUrlCache.get(cacheKeyFor(value, accent));

  if (cached) {
    playBlobUrl(cached, token, value, options, accent);
    return;
  }

  let bridged = false;
  const bridgeId = window.setTimeout(() => {
    if (token !== speakToken || bridged) return;
    bridged = speakBrowserFallback(value, options, accent);
  }, BRIDGE_WAIT_MS);

  void fetchNeuralUrl(value, accent).then((url) => {
    window.clearTimeout(bridgeId);
    if (token !== speakToken) return;
    if (url) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      playBlobUrl(url, token, value, options, accent);
      return;
    }
    if (!bridged) speakBrowserFallback(value, options, accent);
  });
}
