import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let currentAudio: HTMLAudioElement | null = null;
let speakToken = 0;

/** In-memory neural audio — same word plays instantly on repeat / after prefetch. */
const audioUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const MAX_AUDIO_CACHE = 48;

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

function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = normLang(voice.lang);
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 100;
    else if (lang === "en") score += 20;
    else if (isUkLocale(lang) || lang.startsWith("en-au")) score -= 120;
    if (/\b(ryan|daniel|george|oliver|hazel|libby|sonia|serena)\b/.test(name)) score -= 80;
  } else {
    if (isUkLocale(lang)) score += 100;
    else if (lang === "en") score += 20;
    else if (lang.startsWith("en-us")) score -= 120;
  }

  const matureMale =
    accent === "US"
      ? ["andrew", "guy", "davis", "christopher", "eric", "tony", "steffan", "google us english male", "alex"]
      : ["ryan", "thomas", "george", "roger", "daniel", "google uk english male"];

  for (const hint of matureMale) {
    if (name.includes(hint)) {
      score += 100;
      break;
    }
  }
  if (/\bmale\b/.test(name)) score += 30;
  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 40;

  const avoid = [
    "justin", "kevin", "ivy", "joey", "salli", "joanna", "amy", "emma",
    "aria", "jenny", "sara", "zira", "samantha", "susan", "hazel",
    "libby", "sonia", "serena", "kate", "kimberly", "kendra", "nicole",
    "female", "woman", "girl", "child",
  ];
  for (const hint of avoid) {
    if (name.includes(hint)) {
      score -= 90;
      break;
    }
  }
  if (/\bfemale\b/.test(name)) score -= 50;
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
  cachedVoice = ranked[0] || null;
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

function stopAll() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
}

function speakBrowserFallback(value: string, options?: { lang?: string; rate?: number }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  ensureVoicesLoaded();
  const settings = readLearnOptions();
  const accent = settings.accent === "UK" ? "UK" : "US";
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || accentToLang(accent);
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  utterance.pitch = 1;
  const voice = pickVoice(accent);
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function playBlobUrl(url: string, token: number, value: string, options?: { lang?: string; rate?: number }) {
  const audio = new Audio(url);
  currentAudio = audio;
  audio.onended = () => {
    if (currentAudio === audio) currentAudio = null;
  };
  audio.onerror = () => {
    if (currentAudio === audio) currentAudio = null;
    if (token === speakToken) speakBrowserFallback(value, options);
  };
  void audio.play().catch(() => {
    if (token === speakToken) speakBrowserFallback(value, options);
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
  return `v6-andrew|${accent}|${value}`;
}

async function fetchNeuralUrl(value: string, accent: Accent): Promise<string | null> {
  const key = cacheKeyFor(value, accent);
  const hit = audioUrlCache.get(key);
  if (hit) return hit;

  const pending = inflight.get(key);
  if (pending) return pending;

  const work = (async () => {
    try {
      const response = await fetch(
        `/api/speech?text=${encodeURIComponent(value)}&accent=${encodeURIComponent(accent)}`,
      );
      if (!response.ok) return null;
      const contentType = response.headers.get("content-type") || "";
      const blob = await response.blob();
      if (!contentType.includes("audio") || blob.size < 800) return null;
      const url = URL.createObjectURL(blob);
      rememberAudioUrl(key, url);
      return url;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, work);
  return work;
}

/** Warm Edge TTS so the first tap/flip is instant instead of 2–5s cold. */
export function prefetchSpeech(rawValue: string, options?: { lang?: string }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (!settings.sound) return;
  const accent = resolveAccent(options);
  void fetchNeuralUrl(value, accent);
}

/**
 * Premium: Edge Andrew (US) / Ryan (UK).
 * Prefetch fills the cache so play is instant; cold miss still waits for neural (not robotic bridge).
 */
export function speakText(rawValue: string, options?: { lang?: string; rate?: number; force?: boolean }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (!settings.sound && !options?.force) return;

  stopAll();
  const token = ++speakToken;
  const accent = resolveAccent(options);

  void (async () => {
    const url = await fetchNeuralUrl(value, accent);
    if (token !== speakToken) return;
    if (url) {
      playBlobUrl(url, token, value, options);
      return;
    }
    speakBrowserFallback(value, { ...options, lang: accentToLang(accent) });
  })();
}
