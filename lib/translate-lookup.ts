import { groqJson } from "@/lib/ai/groq";
import { appLanguageEnglishName, type AppLanguageCode } from "@/lib/language-labels";

function isQuotaMessage(text: string) {
  const upper = text.toUpperCase();
  return (
    upper.includes("MYMEMORY WARNING") ||
    upper.includes("YOU USED ALL AVAILABLE FREE TRANSLATIONS") ||
    upper.includes("QUERY LENGTH LIMIT EXCEEDED") ||
    upper.includes("NO MORE TRANSLATIONS AVAILABLE")
  );
}

/** MyMemory uses inconsistent Kurdish codes — try several pairs. */
function langPairs(from: string, to: string): string[] {
  const pairs = new Set<string>();
  const add = (a: string, b: string) => pairs.add(`${a}|${b}`);
  add(from, to);
  if (from === "ku") {
    add("ckb", to);
    add("kmr", to);
    add("ku", to === "tr" ? "tr" : to);
  }
  if (to === "ku") {
    add(from, "ckb");
    add(from, "kmr");
  }
  return [...pairs];
}

async function translateWithMyMemory(text: string, from: string, to: string, email?: string | null) {
  for (const langpair of langPairs(from, to)) {
    const params = new URLSearchParams({ q: text, langpair });
    const de = email || process.env.MYMEMORY_EMAIL || process.env.TRANSLATE_EMAIL;
    if (de) params.set("de", de);

    const response = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`, {
      cache: "no-store",
    });
    const data = (await response.json()) as {
      responseData?: { translatedText?: string };
    };
    const translation = String(data.responseData?.translatedText || "").trim();
    if (isQuotaMessage(translation)) {
      return { ok: false as const, code: "QUOTA" as const, translation: "" };
    }
    if (translation && translation.toLocaleLowerCase("tr-TR") !== text.toLocaleLowerCase("tr-TR")) {
      return { ok: true as const, translation };
    }
  }
  return { ok: false as const, code: "EMPTY" as const, translation: "" };
}

async function translateWithGroq(text: string, from: string, to: string) {
  const fromName = appLanguageEnglishName(from as AppLanguageCode);
  const toName = appLanguageEnglishName(to as AppLanguageCode);
  const result = await groqJson<{ translation: string }>(
    `You are a precise bilingual dictionary translator. Translate from ${fromName} (${from}) to ${toName} (${to}). Return ONLY JSON {"translation":"..."} with a short natural gloss (1-4 words for single words). No notes.`,
    text,
    { timeoutMs: 12_000, maxAttempts: 2, temperature: 0.05 },
  );
  const translation = String(result.translation || "").trim();
  if (!translation || isQuotaMessage(translation)) return "";
  if (translation.toLocaleLowerCase("tr-TR") === text.toLocaleLowerCase("tr-TR")) return "";
  return translation;
}

export type TranslateLookupResult = {
  translation: string;
  via?: "mymemory" | "groq";
  code?: "QUOTA" | "EMPTY";
};

/**
 * Best-effort gloss for card enrich / translate API.
 * Kurdish (ku) always tries Groq when MyMemory misses — MyMemory often lacks ku|tr.
 */
export async function lookupTranslation(
  text: string,
  from: string,
  to: string,
  options?: { email?: string | null; allowGroq?: boolean },
): Promise<TranslateLookupResult> {
  const trimmed = text.trim().slice(0, 400);
  if (trimmed.length < 1) return { translation: "" };

  const fromLang = from || "en";
  const toLang = to || "tr";
  const allowGroq = options?.allowGroq !== false && Boolean(process.env.GROQ_API_KEY);

  const primary = await translateWithMyMemory(trimmed, fromLang, toLang, options?.email);
  if (primary.ok) return { translation: primary.translation, via: "mymemory" };

  // Groq when MyMemory misses (EMPTY) or is rate-limited — KU especially, but any pair.
  const needsGroq =
    allowGroq
    && (fromLang === "ku" || toLang === "ku" || primary.code === "QUOTA" || primary.code === "EMPTY");
  if (needsGroq) {
    try {
      const fallback = await translateWithGroq(trimmed, fromLang, toLang);
      if (fallback) return { translation: fallback, via: "groq" };
    } catch (error) {
      console.error("groq translate lookup", error);
    }
  }

  if (primary.code === "QUOTA") return { translation: "", code: "QUOTA" };
  return { translation: "", code: "EMPTY" };
}
