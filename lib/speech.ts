import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let currentAudio: HTMLAudioElement | null = null;
let speakToken = 0;

/** In-memory neural audio — same word plays instantly on repeat (My Cards / learn). */
const audioUrlCache = new Map<string, string>();
const MAX_AUDIO_CACHE = 40;

function localeMatches(lang: string, accent: Accent) {
  const value = lang.toLowerCase();
  if (accent === "US") return value.startsWith("en-us") || value === "en";
  return value.startsWith("en-gb") || value.startsWith("en-uk");
}

/** Prefer mature male voices in the REQUESTED accent only — never pick UK for US. */
function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 80;
    else if (lang === "en") score += 15;
    else if (lang.startsWith("en-gb") || lang.startsWith("en-uk") || lang.startsWith("en-au")) score -= 200;
    // UK-named voices must never win for US
    if (/\b(ryan|daniel|george|thomas|oliver|thomas|hazel|susan|libby|sonia|serena)\b/.test(name)) score -= 150;
  } else {
    if (lang.startsWith("en-gb") || lang.startsWith("en-uk")) score += 80;
    else if (lang === "en") score += 15;
    else if (lang.startsWith("en-us")) score -= 200;
    if (/\b(andrew|guy|davis|eric|christopher|tony|steffan)\b/.test(name)) score -= 80;
  }

  const matureMale =
    accent === "US"
      ? [
          "microsoft andrew", "andrew neural", "andrew online", "andrew",
          "microsoft guy", "guy neural", "guy",
          "microsoft davis", "davis",
          "microsoft christopher", "christopher",
          "microsoft eric", "eric",
          "microsoft tony", "tony",
          "microsoft steffan", "steffan",
          "google us english male",
          "alex",
        ]
      : [
          "microsoft ryan", "ryan neural", "ryan",
          "microsoft thomas", "thomas",
          "microsoft george", "george",
          "microsoft roger", "roger",
          "google uk english male",
          "daniel",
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
  const voices = window.speechSynthesis.getVoices().filter((voice) => {
    const lang = voice.lang.toLowerCase();
    if (!lang.startsWith("en")) return false;
    // Hard filter: wrong country locale out
    if (accent === "US" && (lang.startsWith("en-gb") || lang.startsWith("en-uk") || lang.startsWith("en-au"))) return false;
    if (accent === "UK" && lang.startsWith("en-us")) return false;
    return true;
  });
  if (!voices.length) {
    cachedVoice = null;
    cachedAccent = accent;
    return null;
  }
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
  const voice = pickVoice(accent);
  // If we can't find a matching-locale voice, stay silent rather than speak UK for US.
  if (!voice || !localeMatches(voice.lang, accent)) return;

  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || accentToLang(accent);
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  utterance.pitch = 1;
  utterance.voice = voice;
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
 * Premium path: en-US-AndrewNeural (General American) / en-GB-RyanNeural.
 * No early browser bridge — that was sneaking in UK system voices.
 */
export function speakText(rawValue: string, options?: { lang?: string; rate?: number; force?: boolean }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return;
  const settings = readLearnOptions();
  if (!settings.sound && !options?.force) return;

  stopAll();
  const token = ++speakToken;
  // Prefer explicit lang from caller; default US
  const accent: Accent =
    options?.lang?.toLowerCase().startsWith("en-gb") || options?.lang?.toLowerCase().startsWith("en-uk")
      ? "UK"
      : settings.accent === "UK" && !options?.lang
        ? "UK"
        : "US";
  const key = `v3-andrew|${accent}|${value}`;

  const cached = audioUrlCache.get(key);
  if (cached) {
    playBlobUrl(cached, token, value, options);
    return;
  }

  void (async () => {
    try {
      const response = await fetch(
        `/api/speech?text=${encodeURIComponent(value)}&accent=${encodeURIComponent(accent)}`,
      );
      if (!response.ok) throw new Error("speech api");
      const blob = await response.blob();
      if (token !== speakToken) return;
      const url = URL.createObjectURL(blob);
      rememberAudioUrl(key, url);
      if (token !== speakToken) return;
      playBlobUrl(url, token, value, options);
    } catch {
      if (token === speakToken) speakBrowserFallback(value, { ...options, lang: accentToLang(accent) });
    }
  })();
}
