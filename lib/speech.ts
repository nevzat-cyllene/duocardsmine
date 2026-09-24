import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;

function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;
  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 50;
    else if (lang.startsWith("en")) score += 15;
    if (name.includes("google us") || name.includes("united states")) score += 40;
    if (name.includes("microsoft aria") || name.includes("aria")) score += 35;
    if (name.includes("jenny") || name.includes("sara") || name.includes("zira")) score += 25;
    if (name.includes("samantha") || name.includes("alex")) score += 20;
  } else {
    if (lang.startsWith("en-gb")) score += 50;
    else if (lang.startsWith("en")) score += 15;
    if (name.includes("google uk") || name.includes("united kingdom") || name.includes("british")) score += 40;
    if (name.includes("microsoft libby") || name.includes("libby") || name.includes("sonia") || name.includes("ryan")) score += 35;
    if (name.includes("daniel") || name.includes("serena") || name.includes("kate")) score += 25;
  }
  if (name.includes("natural") || name.includes("neural")) score += 15;
  if (voice.localService) score += 5;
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

export function speakText(rawValue: string, options?: { lang?: string; rate?: number; force?: boolean }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const settings = readLearnOptions();
  if (!settings.sound && !options?.force) return;

  ensureVoicesLoaded();
  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();

  const accent = settings.accent;
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || accentToLang(accent);
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  utterance.pitch = 1;
  const voice = pickVoice(accent);
  if (voice) utterance.voice = voice;

  if (!voice && window.speechSynthesis.getVoices().length === 0) {
    window.setTimeout(() => {
      const late = pickVoice(accent);
      if (late) utterance.voice = late;
      window.speechSynthesis.speak(utterance);
    }, 120);
    return;
  }

  window.speechSynthesis.speak(utterance);
}
