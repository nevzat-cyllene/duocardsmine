export type PracticeCard = {
  notes?: string | null;
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  example_translation?: string | null;
  /** From card_progress — used to prefer recently studied / reset words. */
  last_reviewed_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  due_at?: string | null;
  state?: string | null;
  review_box?: number | null;
  incorrect_reviews?: number | null;
  total_reviews?: number | null;
};
