import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;

/** Prefer a confident male English voice (Guy / David / Daniel / Google Male…). */
function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 50;
    else if (lang.startsWith("en")) score += 12;
  } else {
    if (lang.startsWith("en-gb")) score += 50;
    else if (lang.startsWith("en")) score += 12;
  }

  // Charismatic / natural male voices — highest priority
  const malePremium = [
    "microsoft guy",
    "guy",
    "microsoft andrew",
    "andrew",
    "microsoft christopher",
    "christopher",
    "microsoft eric",
    "eric",
    "microsoft ryan",
    "ryan",
    "microsoft brian",
    "brian",
    "microsoft david",
    "david",
    "microsoft george",
    "george",
    "microsoft thomas",
    "thomas",
    "microsoft roger",
    "daniel",
    "alex",
    "fred",
    "tom",
    "bruce",
    "google us english male",
    "google uk english male",
    "english male",
    " male",
  ];
  for (const hint of malePremium) {
    if (name.includes(hint)) {
      score += 90;
      break;
    }
  }
  if (/\bmale\b/.test(name)) score += 40;

  // Soft demote of common female voices so they never win when a male exists
  const female = [
    "aria", "jenny", "sara", "zira", "samantha", "susan", "hazel",
    "libby", "sonia", "serena", "kate", "emma", "joanna", "salli",
    "ivy", "kimberly", "kendra", "amy", "female", "woman", "girl",
  ];
  for (const hint of female) {
    if (name.includes(hint)) {
      score -= 80;
      break;
    }
  }
  if (/\bfemale\b/.test(name)) score -= 50;

  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 20;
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
  // Slightly measured rate + lower pitch → more confident male delivery
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.9);
  utterance.pitch = 0.88;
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
