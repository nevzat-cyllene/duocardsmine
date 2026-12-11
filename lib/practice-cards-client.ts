import { writePracticeCache } from "@/lib/practice-cache";
import type { PracticeCard } from "@/lib/practice-types";

const inFlight = new Map<string, Promise<PracticeCard[]>>();
let activeLanguage = "";

/** Share one full-deck refresh when the Games tab and a game route mount together. */
export function refreshPracticeCards(studyLanguage?: string | null): Promise<PracticeCard[]> {
  const language = studyLanguage?.trim().toLowerCase() || "en";
  const existing = inFlight.get(language);
  if (existing) return existing;
  activeLanguage = language;

  const request = fetch(`/api/practice/cards?lang=${encodeURIComponent(language)}`, { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error("Practice cards could not be loaded.");
      const data = (await response.json()) as { cards?: PracticeCard[] };
      const cards = Array.isArray(data.cards) ? data.cards : [];
      if (activeLanguage === language) writePracticeCache(cards, language);
      return cards;
    });

  const pending = request.finally(() => {
    if (inFlight.get(language) === pending) inFlight.delete(language);
  });
  inFlight.set(language, pending);
  return pending;
}
