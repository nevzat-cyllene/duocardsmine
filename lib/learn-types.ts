import type { StreakStats } from "@/lib/streak";

export type LearnProgress = { state: string; review_box: number; due_at: string | null };

export type LearnCard = {
  notes?: string | null;
  study_language?: string | null;
  id: string;
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  phonetic: string | null;
  image_url: string | null;
  synonyms: string[] | null;
  usage_note: string | null;
  progress: LearnProgress | null;
};

export type LearnQueuePayload = {
  userId?: string;
  nextDueAt?: string | null;
  newRemaining?: number;
  queue: LearnCard[];
  streakStats: StreakStats;
  fetchedAt: number;
  /** Active study language this queue was built for (ku/tr/en/…). */
  studyLanguage?: string;
  /** This queue is the deck the learner left. A later fetch must not replace it. */
  resume?: boolean;
};
