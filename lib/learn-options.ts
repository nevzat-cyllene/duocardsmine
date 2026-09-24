export type Accent = "US" | "UK";
export type CardFilter = "all" | "new" | "learning" | "learned";

export type LearnOptions = {
  sound: boolean;
  accent: Accent;
  showPronunciation: boolean;
  showImages: boolean;
  slowAudio: boolean;
  filter: CardFilter;
};

const KEY = "wordnest-learn-options-v1";

export const defaultLearnOptions: LearnOptions = {
  sound: true,
  accent: "US",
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
