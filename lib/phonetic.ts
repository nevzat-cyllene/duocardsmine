/** Prefer real dictionary IPA (US). Never invent pronunciation. */

type DictEntry = {
  word?: string;
  phonetic?: string;
  phonetics?: Array<{ text?: string; audio?: string }>;
};

function normalizeIpa(raw: string) {
  let text = raw.trim();
  if (!text) return "";
  // Keep slash-wrapped IPA; strip weird wrappers
  text = text.replace(/^\[|\]$/g, "/");
  if (!text.startsWith("/")) text = `/${text}`;
  if (!text.endsWith("/")) text = `${text}/`;
  // Collapse accidental double slashes
  text = text.replace(/^\/+/, "/").replace(/\/+$/, "/");
  if (text === "//") return "";
  return text;
}

function scorePhonetic(item: { text?: string; audio?: string }) {
  const text = (item.text || "").trim();
  if (!text) return -1;
  let score = 10;
  const audio = (item.audio || "").toLowerCase();
  if (audio.includes("-us") || audio.includes("_us") || audio.includes("us.mp3")) score += 50;
  if (audio.includes("-uk") || audio.includes("_uk") || audio.includes("uk.mp3") || audio.includes("gb")) score -= 20;
  if (audio) score += 15;
  // Prefer fuller IPA with stress marks
  if (text.includes("ˈ") || text.includes("'") || text.includes("ˌ")) score += 8;
  return score;
}

/** Look up US-leaning IPA from Free Dictionary API. Returns "" if unknown — never guess. */
export async function fetchPhonetic(word: string): Promise<string> {
  const clean = word
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en-US")
    // Only single dictionary headwords — phrases/typos often have no reliable IPA
    .replace(/[^\p{L}\p{M}'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)[0] || "";
  if (clean.length < 2 || clean.length > 40) return "";

  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      { next: { revalidate: 60 * 60 * 24 } },
    );
    if (!response.ok) return "";
    const data = (await response.json()) as DictEntry[];
    const entry = data?.[0];
    if (!entry) return "";

    const candidates = [
      ...(entry.phonetics || []),
      ...(entry.phonetic ? [{ text: entry.phonetic }] : []),
    ].filter((item) => item.text);

    if (!candidates.length) return "";

    candidates.sort((a, b) => scorePhonetic(b) - scorePhonetic(a));
    const best = candidates[0]?.text || "";
    return normalizeIpa(best);
  } catch {
    return "";
  }
}
