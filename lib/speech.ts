let cachedUsVoice: SpeechSynthesisVoice | null | undefined;

function scoreVoice(voice: SpeechSynthesisVoice) {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (voice.lang.toLowerCase().startsWith("en-us")) score += 50;
  else if (voice.lang.toLowerCase().startsWith("en")) score += 20;
  if (name.includes("google us") || name.includes("google english united states")) score += 40;
  if (name.includes("microsoft aria") || name.includes("aria")) score += 35;
  if (name.includes("jenny") || name.includes("sara") || name.includes("zira")) score += 25;
  if (name.includes("samantha") || name.includes("alex")) score += 20;
  if (name.includes("natural") || name.includes("neural")) score += 15;
  if (voice.localService) score += 5;
  return score;
}

function pickUsVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  if (cachedUsVoice !== undefined) return cachedUsVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const ranked = [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  cachedUsVoice = ranked[0] || null;
  return cachedUsVoice;
}

function ensureVoicesLoaded() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (window.speechSynthesis.getVoices().length) return;
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    cachedUsVoice = undefined;
    pickUsVoice();
  }, { once: true });
}

if (typeof window !== "undefined") ensureVoicesLoaded();

export function speakText(value: string, options?: { lang?: string; rate?: number }) {
  if (!value || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  ensureVoicesLoaded();
  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();

  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || "en-US";
  utterance.rate = options?.rate ?? 0.92;
  utterance.pitch = 1;
  const voice = pickUsVoice();
  if (voice) utterance.voice = voice;

  // Voices sometimes load late on first click — retry once after a short wait.
  if (!voice && window.speechSynthesis.getVoices().length === 0) {
    window.setTimeout(() => {
      const late = pickUsVoice();
      if (late) utterance.voice = late;
      window.speechSynthesis.speak(utterance);
    }, 120);
    return;
  }

  window.speechSynthesis.speak(utterance);
}
