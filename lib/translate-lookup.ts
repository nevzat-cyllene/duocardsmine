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

/** Multi-word / sentence → need idiomatic AI, not MyMemory calques. */
export function isTranslatePhrase(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length >= 2;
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

/** Reject obvious machine mush so we fall through to Groq. */
function isUsableMachineGloss(source: string, translation: string) {
  const src = source.trim();
  const out = translation.trim();
  if (!out || isQuotaMessage(out)) return false;
  if (out.toLocaleLowerCase("tr-TR") === src.toLocaleLowerCase("tr-TR")) return false;
  // MyMemory often echoes "INVALID" / HTML / URLs
  if (/<|\bhttps?:\/\//i.test(out)) return false;
  if (/^(INVALID|ERROR|PLEASE SELECT)/i.test(out)) return false;
  return out.length >= 1;
}

async function translateWithMyMemory(text: string, from: string, to: string, email?: string | null) {
  for (const langpair of langPairs(from, to)) {
    const params = new URLSearchParams({ q: text, langpair });
    const de = email || process.env.MYMEMORY_EMAIL || process.env.TRANSLATE_EMAIL;
    if (de) params.set("de", de);

    const response = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return { ok: false as const, code: "EMPTY" as const, translation: "" };
    const data = (await response.json()) as {
      responseData?: { translatedText?: string };
    };
    const translation = String(data.responseData?.translatedText || "").trim();
    if (isQuotaMessage(translation)) {
      return { ok: false as const, code: "QUOTA" as const, translation: "" };
    }
    if (isUsableMachineGloss(text, translation)) {
      return { ok: true as const, translation };
    }
  }
  return { ok: false as const, code: "EMPTY" as const, translation: "" };
}

async function translateWithGroq(
  text: string,
  from: string,
  to: string,
  mode: "gloss" | "natural",
) {
  const fromName = appLanguageEnglishName(from as AppLanguageCode);
  const toName = appLanguageEnglishName(to as AppLanguageCode);
  const system =
    mode === "natural"
      ? `You are a professional translator for a language-learning app (like Duolingo quality).
Translate from ${fromName} (${from}) to ${toName} (${to}).
Return ONLY JSON {"translation":"..."}.

Hard rules:
- Natural, idiomatic ${toName} a fluent native speaker would actually say
- NEVER translate word-for-word (no calques). Translate meaning and tone.
- Idioms/expressions → sense, not literal words
  (e.g. EN "retain your wonder" → TR "merakını / hayranlığını koru" style — NOT "şaşkınlığını koru")
- Keep register: poetic stays warm; casual stays casual
- No quotes, no alternatives, no notes, no pronunciation`
      : `You are a precise bilingual dictionary for learners.
Translate from ${fromName} (${from}) to ${toName} (${to}).
Return ONLY JSON {"translation":"..."}.
Short natural gloss (1–5 words for a headword). No notes, no lists.`;

  const result = await groqJson<{ translation: string }>(system, text, {
    timeoutMs: mode === "natural" ? 9_000 : 8_000,
    maxAttempts: 2,
    temperature: mode === "natural" ? 0.2 : 0.05,
  });
  const translation = String(result.translation || "").trim();
  if (!translation || isQuotaMessage(translation)) return "";
  if (translation.toLocaleLowerCase("tr-TR") === text.toLocaleLowerCase("tr-TR")) return "";
  return translation.replace(/^["'«»]|["'«»]$/g, "").trim();
}

export type TranslateLookupResult = {
  translation: string;
  via?: "mymemory" | "groq";
  code?: "QUOTA" | "EMPTY";
};

/**
 * Learner-quality lookup:
 * - Phrases/sentences → Groq idiomatic first (MyMemory is calque junk)
 * - Single words → MyMemory fast, Groq if miss/quota/junk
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
  const phrase = isTranslatePhrase(trimmed);

  // Phrases: Groq first — this is the quality path for ORDER clues + example lines.
  if (phrase && allowGroq) {
    try {
      const natural = await translateWithGroq(trimmed, fromLang, toLang, "natural");
      if (natural) return { translation: natural, via: "groq" };
    } catch (error) {
      console.error("groq phrase translate", error);
    }
    const fallback = await translateWithMyMemory(trimmed, fromLang, toLang, options?.email);
    if (fallback.ok) return { translation: fallback.translation, via: "mymemory" };
    if (fallback.code === "QUOTA") return { translation: "", code: "QUOTA" };
    return { translation: "", code: "EMPTY" };
  }

  // Headwords: cheap MyMemory, then Groq polish/fallback.
  const primary = await translateWithMyMemory(trimmed, fromLang, toLang, options?.email);
  if (primary.ok && !allowGroq) {
    return { translation: primary.translation, via: "mymemory" };
  }

  const needsGroq =
    allowGroq
    && (
      fromLang === "ku"
      || toLang === "ku"
      || !primary.ok
      || primary.code === "QUOTA"
      || primary.code === "EMPTY"
    );

  if (needsGroq || (allowGroq && primary.ok && phrase)) {
    try {
      const mode = phrase ? "natural" : "gloss";
      const groqOut = await translateWithGroq(trimmed, fromLang, toLang, mode);
      if (groqOut) return { translation: groqOut, via: "groq" };
    } catch (error) {
      console.error("groq translate lookup", error);
    }
  }

  if (primary.ok) return { translation: primary.translation, via: "mymemory" };
  if (primary.code === "QUOTA") return { translation: "", code: "QUOTA" };
  return { translation: "", code: "EMPTY" };
}
