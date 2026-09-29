import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let sharedAudio: HTMLAudioElement | null = null;
let currentAudio: HTMLAudioElement | null = null;
let speakToken = 0;
let unlockToken = 0;

const audioUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const MAX_AUDIO_CACHE = 80;
const SPEECH_VERSION = "v11-andrew";
const ANDREW_WAIT_MS = 230;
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

function getSharedAudio() {
  if (typeof window === "undefined") return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
  }
  return sharedAudio;
}

/**
 * Gesture unlock only. Never pause/reset audio after a real speak() has started —
 * that race was silencing Andrew after SpeakButton pointerDown.
 */
export function unlockSpeech() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.resume(); } catch { /* ignore */ }
  }
  const audio = getSharedAudio();
  if (!audio) return;
  const myUnlock = ++unlockToken;
  audio.muted = true;
  if (!audio.src) audio.src = SILENT_WAV;
  void audio.play().then(() => {
    if (myUnlock !== unlockToken) return;
    // Only tear down if speakText has not claimed the element yet.
    if (speakToken === 0 || currentAudio !== audio || audio.src === SILENT_WAV || audio.src.startsWith("data:")) {
      try { audio.pause(); } catch { /* ignore */ }
      try { audio.currentTime = 0; } catch { /* ignore */ }
    }
    audio.muted = false;
  }).catch(() => {
    if (myUnlock === unlockToken) audio.muted = false;
  });
}

function stopAll() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    try { currentAudio.currentTime = 0; } catch { /* ignore */ }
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

function andrewPlaybackRate(options?: { rate?: number }) {
  const settings = readLearnOptions();
  const requested = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  // The MP3 is already slightly slower. 0.92 is the normal browser baseline, so play Andrew at 1.
  const scaled = requested / 0.92;
  return Math.min(1.25, Math.max(0.5, Math.round(scaled * 100) / 100));
}

function playBlob(url: string, token: number, value: string, options?: { lang?: string; rate?: number }) {
  const audio = getSharedAudio();
  if (!audio) {
    speakBrowserFallback(value, options);
    return;
  }
  // Invalidate any in-flight unlock cleanup.
  unlockToken += 1;
  const rate = andrewPlaybackRate(options);
  const applyRate = () => {
    try { audio.playbackRate = rate; } catch { /* ignore */ }
  };
  audio.muted = false;
  audio.pause();
  audio.src = url;
  applyRate();
  currentAudio = audio;
  audio.onended = () => {
    if (currentAudio === audio) currentAudio = null;
  };
  audio.onerror = () => {
    if (token === speakToken) speakBrowserFallback(value, options);
  };
  audio.onloadedmetadata = applyRate;
  void audio.play().then(applyRate).catch(() => {
    if (token === speakToken) speakBrowserFallback(value, options);
  });
}

function rememberAudioUrl(key: string, url: string) {
  if (audioUrlCache.has(key) && audioUrlCache.get(key) !== url) {
    const old = audioUrlCache.get(key);
    if (old) URL.revokeObjectURL(old);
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

async function fetchNeuralUrl(value: string, accent: Accent): Promise<string | null> {
  const key = cacheKeyFor(value, accent);
  const hit = audioUrlCache.get(key);
  if (hit) return hit;

  const existing = inflight.get(key);
  if (existing) return existing;

  const work = (async () => {
    try {
      const response = await fetch(speechUrl(value, accent), { cache: "no-store" });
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

export function prefetchSpeech(rawValue: string, options?: { lang?: string }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return Promise.resolve(null);
  return fetchNeuralUrl(value, resolveAccent(options));
}

export async function prefetchSpeechQueue(rawValues: string[], options?: { lang?: string }) {
  const unique = [...new Set(rawValues.map(spokenText).filter(Boolean))];
  if (!unique.length) return;
  await prefetchSpeech(unique[0], options);
  void Promise.all(unique.slice(1).map((value) => prefetchSpeech(value, options)));
}

/**
 * Cache hit → Andrew immediately.
 * Prefetch/inflight/cold → wait briefly for Andrew; browser only if that wait or the API fails.
 * Soft-wait applies to the inflight path too (SpeakButton pointerDown used to leave a silent gap).
 */
export function speakText(
  rawValue: string,
  options?: { lang?: string; rate?: number; force?: boolean; auto?: boolean },
) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (options?.auto && !settings.sound && !options.force) return;

  stopAll();
  const token = ++speakToken;
  const accent = resolveAccent(options);
  const key = cacheKeyFor(value, accent);
  const cached = audioUrlCache.get(key);

  if (cached) {
    playBlob(cached, token, value, options);
    return;
  }

  let browserStarted = false;
  const startBrowser = () => {
    if (token !== speakToken || browserStarted) return;
    browserStarted = true;
    speakBrowserFallback(value, { ...options, lang: accentToLang(accent) });
  };

  const waitId = window.setTimeout(startBrowser, ANDREW_WAIT_MS);

  void fetchNeuralUrl(value, accent).then((url) => {
    window.clearTimeout(waitId);
    if (token !== speakToken) return;
    if (url) {
      if (browserStarted && "speechSynthesis" in window) window.speechSynthesis.cancel();
      playBlob(url, token, value, options);
      return;
    }
    startBrowser();
  });
}
