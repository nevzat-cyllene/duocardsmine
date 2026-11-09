/** Versioned dictionary content in the existing notes column; preserves personal notes.
 * This keeps deployed databases compatible without requiring a schema migration.
 */
const MARKER = "\n\n[cyllene-dictionary:v1]\n";
export type CardContent = {
  version: 1;
  target: string;
  nativeLanguage: string;
  definitionTurkish: string;
  examples: Array<{ english: string; turkish: string }>;
};

export function readCardContent(notes: string | null | undefined, target?: string): CardContent | null {
  const index = (notes || "").lastIndexOf(MARKER);
  if (index < 0) return null;
  try {
    const data = JSON.parse(notes!.slice(index + MARKER.length)) as CardContent;
    if (data.version !== 1 || typeof data.target !== "string" || typeof data.nativeLanguage !== "string") return null;
    if (target && data.target !== target.trim()) return null;
    if (!Array.isArray(data.examples)) return null;
    return { ...data, definitionTurkish: String(data.definitionTurkish || ""), examples: data.examples
      .filter((ex) => ex && typeof ex.english === "string" && typeof ex.turkish === "string")
      .slice(0, 3) };
  } catch { return null; }
}

export function writeCardContent(notes: string | null | undefined, content: Omit<CardContent, "version">): string {
  const index = (notes || "").lastIndexOf(MARKER);
  const personal = index < 0 ? (notes || "") : notes!.slice(0, index);
  const unique = new Set<string>();
  const examples = content.examples.filter((ex) => {
    const key = ex.english.trim().toLowerCase();
    if (!key || !ex.turkish.trim() || unique.has(key)) return false;
    unique.add(key);
    return true;
  }).slice(0, 3);
  return personal + MARKER + JSON.stringify({ ...content, target: content.target.trim(), examples, version: 1 });
}

export function hasThreeExamples(data: { examples?: Array<{ english?: string; turkish?: string }> } | null | undefined) {
  const examples = data?.examples || [];
  return examples.length === 3 && examples.every((ex) => ex.english?.trim() && ex.turkish?.trim())
    && new Set(examples.map((ex) => ex.english!.trim().toLowerCase())).size === 3;
}
