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
const SPEECH_VERSION = "v12-andrew";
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
  const maleOnly = ranked.filter((voice) => isClearlyMale(voice) || !isClearlyFemale(voice));
  const withoutFemale = ranked.filter((voice) => !isClearlyFemale(voice));
  cachedVoice = maleOnly[0] || withoutFemale[0] || ranked[0] || null;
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
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
  utterance.pitch = 0.82;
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
 * Edge Andrew (US) / Ryan (UK) only on the happy path.
 * Never start the OS voice first — that was the "teenage girl" the user hated.
 * Browser English is last resort when the neural request truly fails.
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
  const cached = audioUrlCache.get(cacheKeyFor(value, accent));

  if (cached) {
    playBlob(cached, token, value, options);
    return;
  }

  // Keep the shared Audio element unlocked while Andrew downloads (gesture continuity).
  const audio = getSharedAudio();
  if (audio) {
    unlockToken += 1;
    audio.muted = true;
    if (!audio.src || audio.src.startsWith("data:")) audio.src = SILENT_WAV;
    void audio.play().catch(() => { /* ignore */ });
  }

  void fetchNeuralUrl(value, accent).then((url) => {
    if (token !== speakToken) return;
    if (url) {
      playBlob(url, token, value, options);
      return;
    }
    speakBrowserFallback(value, { ...options, lang: accentToLang(accent) });
  });
}
