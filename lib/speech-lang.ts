import type { Accent } from "@/lib/learn-options";
import { accentToLang } from "@/lib/learn-options";

/** Map app study/native language codes → BCP-47 for TTS. */
export function appLangToSpeechLang(code: string | null | undefined, accent: Accent = "US"): string {
  const c = String(code || "en").trim().toLowerCase();
  if (c === "tr") return "tr-TR";
  if (c === "ku") return "ku";
  if (c === "de") return "de-DE";
  if (c === "es") return "es-ES";
  if (c === "fr") return "fr-FR";
  if (c === "en") return accentToLang(accent);
  return accentToLang(accent);
}

export type SpeechVoiceKey = "US" | "UK" | "TR" | "DE" | "ES" | "FR" | "KU";

/** Voice bucket used by /api/speech cache + Edge neural voices. */
export function speechLangToVoiceKey(lang: string | null | undefined, accent: Accent = "US"): SpeechVoiceKey {
  const value = String(lang || "").toLowerCase().replace(/_/g, "-");
  if (value.startsWith("ku")) return "KU";
  if (value.startsWith("tr")) return "TR";
  if (value.startsWith("de")) return "DE";
  if (value.startsWith("es")) return "ES";
  if (value.startsWith("fr")) return "FR";
  if (value.startsWith("en-gb") || value.startsWith("en-uk")) return "UK";
  if (value.startsWith("en")) return accent === "UK" ? "UK" : "US";
  return accent === "UK" ? "UK" : "US";
}
