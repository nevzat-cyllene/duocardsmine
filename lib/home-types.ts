import type { ActivityStats } from "@/lib/activity-stats";
import type { LearnQueuePayload } from "@/lib/learn-types";
import type { PracticeCard } from "@/lib/practice-types";
import type { StreakStats } from "@/lib/streak";

export type DashboardCard = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
  state: string;
  review_box?: number | null;
  due_at?: string | null;
  study_language?: string | null;
};

export type HomePayload = {
  cards: DashboardCard[];
  streakStats: StreakStats;
  activityStats: ActivityStats;
  learn: LearnQueuePayload;
  practiceCards: PracticeCard[];
  fetchedAt: number;
  /** Study language used to build learn + practice slices. */
  studyLanguage?: string;
};
