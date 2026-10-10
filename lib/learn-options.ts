import { DEFAULT_KU_SPEAKER, normalizeKuSpeaker, type KuSpeakerId } from "@/lib/ku-voices";

export type Accent = "US" | "UK";
export type CardFilter = "all" | "new" | "learning" | "learned";
export type { KuSpeakerId };

export type LearnOptions = {
  sound: boolean;
  accent: Accent;
  /** Free-tier Kurmanji neural speaker id (kurdishtts.com). */
  kuSpeaker: KuSpeakerId;
  showPronunciation: boolean;
  showImages: boolean;
  slowAudio: boolean;
  filter: CardFilter;
};

const KEY = "wordnest-learn-options-v1";

export const defaultLearnOptions: LearnOptions = {
  sound: true,
  accent: "US",
  kuSpeaker: DEFAULT_KU_SPEAKER,
  showPronunciation: true,
  showImages: true,
  slowAudio: false,
  filter: "all",
};

export function readLearnOptions(): LearnOptions {
  if (typeof window === "undefined") return defaultLearnOptions;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return defaultLearnOptions;
    const parsed = JSON.parse(raw) as Partial<LearnOptions>;
    return {
      ...defaultLearnOptions,
      ...parsed,
      accent: parsed.accent === "UK" ? "UK" : "US",
      kuSpeaker: normalizeKuSpeaker(parsed.kuSpeaker),
      filter: ["all", "new", "learning", "learned"].includes(parsed.filter as string)
        ? (parsed.filter as CardFilter)
        : "all",
    };
  } catch {
    return defaultLearnOptions;
  }
}

export function writeLearnOptions(next: LearnOptions) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("wordnest-learn-options", { detail: next }));
}

export function accentToLang(accent: Accent) {
  return accent === "UK" ? "en-GB" : "en-US";
}
