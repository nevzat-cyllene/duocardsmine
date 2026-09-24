/** Prefer stored IPA; otherwise try Free Dictionary API (no key). */
export async function fetchPhonetic(word: string): Promise<string> {
  const clean = word.trim().split(/\s+/)[0] || "";
  if (clean.length < 2) return "";
  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
    );
    if (!response.ok) return "";
    const data = (await response.json()) as Array<{
      phonetic?: string;
      phonetics?: Array<{ text?: string }>;
    }>;
    const entry = data?.[0];
    if (!entry) return "";
    if (entry.phonetic) return entry.phonetic;
    const fromList = entry.phonetics?.find((item) => item.text)?.text;
    return fromList || "";
  } catch {
    return "";
  }
}
