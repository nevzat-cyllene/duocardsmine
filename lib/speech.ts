export function speakText(value: string, options?: { lang?: string; rate?: number }) {
  if (!value || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || "en-US";
  utterance.rate = options?.rate ?? 0.95;
  window.speechSynthesis.speak(utterance);
}
