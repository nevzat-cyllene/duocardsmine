import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let currentAudio: HTMLAudioElement | null = null;
let speakToken = 0;

/** In-memory neural audio — same word plays instantly on repeat (My Cards / learn). */
const audioUrlCache = new Map<string, string>();
const MAX_AUDIO_CACHE = 40;

/** Prefer mature neural male voices; demote robotic / young / female defaults. */
function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 50;
    else if (lang.startsWith("en")) score += 10;
  } else {
    if (lang.startsWith("en-gb")) score += 50;
    else if (lang.startsWith("en")) score += 10;
  }

  const matureMale = [
    "microsoft andrew", "andrew neural", "andrew online", "andrew",
    "microsoft brian", "brian neural", "brian online", "brian",
    "microsoft christopher", "christopher",
    "microsoft guy", "guy neural", "guy online", "guy",
    "microsoft eric", "eric",
    "microsoft ryan", "ryan neural", "ryan",
    "microsoft davis", "davis",
    "microsoft tony", "tony",
    "microsoft george", "george",
    "microsoft thomas", "thomas",
    "microsoft roger", "roger",
    "microsoft steffan", "steffan",
    "google us english male", "google uk english male",
    "daniel", "alex",
  ];
  for (const hint of matureMale) {
    if (name.includes(hint)) {
      score += 120;
      break;
    }
  }
  if (/\bmale\b/.test(name)) score += 35;
  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 45;

  const avoid = [
    "justin", "kevin", "ivy", "joey", "salli", "joanna", "amy", "emma",
    "aria", "jenny", "sara", "zira", "samantha", "susan", "hazel",
    "libby", "sonia", "serena", "kate", "kimberly", "kendra", "nicole",
    "female", "woman", "girl", "child", "desktop", "mobile",
  ];
  for (const hint of avoid) {
    if (name.includes(hint)) {
      score -= 100;
      break;
    }
  }
  if (/\bfemale\b/.test(name)) score -= 60;
  if (voice.localService) score -= 15;
  return score;
}

function pickVoice(accent: Accent): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  if (cachedVoice !== undefined && cachedAccent === accent) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const ranked = [...voices].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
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
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  if (!accent) return voices;
  return [...voices].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
}

/** Text inside [square brackets] is a disambiguation note — never spoken. */
export function spokenText(value: string) {
  return value.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

function stopAll() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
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
  const accent = settings.accent;
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || accentToLang(accent);
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
  utterance.pitch = 0.82;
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

/**
 * Premium path: mature male neural TTS from /api/speech (Andrew US / Ryan UK).
 * Fallback: browser voice if API is slow/fails. Cached clips replay instantly.
 */
export function speakText(rawValue: string, options?: { lang?: string; rate?: number; force?: boolean }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (!settings.sound && !options?.force) return;

  stopAll();
  const token = ++speakToken;
  const accent = settings.accent;
  const key = `${accent}|${value}`;

  const cached = audioUrlCache.get(key);
  if (cached) {
    playBlobUrl(cached, token, value, options);
    return;
  }

  // Don't leave the user in silence while Edge TTS generates — bridge with browser voice.
  let usedBridge = false;
  const bridgeTimer = window.setTimeout(() => {
    if (token !== speakToken) return;
    usedBridge = true;
    speakBrowserFallback(value, options);
  }, 280);

  void (async () => {
    try {
      const response = await fetch(
        `/api/speech?text=${encodeURIComponent(value)}&accent=${encodeURIComponent(accent)}`,
      );
      if (!response.ok) throw new Error("speech api");
      const blob = await response.blob();
      if (token !== speakToken) return;
      window.clearTimeout(bridgeTimer);
      const url = URL.createObjectURL(blob);
      rememberAudioUrl(key, url);
      // Swap to neural when ready (even if bridge already started).
      if (usedBridge) stopAll();
      if (token !== speakToken) return;
      playBlobUrl(url, token, value, options);
    } catch {
      window.clearTimeout(bridgeTimer);
      if (token === speakToken && !usedBridge) speakBrowserFallback(value, options);
    }
  })();
}
