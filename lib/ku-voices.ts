/** Free-tier Kurmanji speakers on kurdishtts.com (v3 catalog). */
export type KuSpeakerId = "kurmanji_6" | "kurmanji_12";

export const KU_SPEAKER_OPTIONS: Array<{
  id: KuSpeakerId;
  modelVersion: "v3";
  label: { tr: string; en: string; ku: string };
  sample: string;
}> = [
  {
    id: "kurmanji_6",
    modelVersion: "v3",
    label: {
      tr: "Kurmanji A — erkek (varsayılan)",
      en: "Kurmanji A — male (default)",
      ku: "Kurmancî A — nêr (standard)",
    },
    sample: "Silav, ez dengê Kurmancî me.",
  },
  {
    id: "kurmanji_12",
    modelVersion: "v3",
    label: {
      tr: "Kurmanji B — alternatif",
      en: "Kurmanji B — alternative",
      ku: "Kurmancî B — alternatîf",
    },
    sample: "Silav, ev dengê duyem e.",
  },
];

export const DEFAULT_KU_SPEAKER: KuSpeakerId = "kurmanji_6";

export function normalizeKuSpeaker(value: unknown): KuSpeakerId {
  return value === "kurmanji_12" ? "kurmanji_12" : "kurmanji_6";
}
