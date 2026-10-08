export type PracticeCard = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  example_translation?: string | null;
  /** From card_progress — used to prefer recently studied words in MATCH. */
  last_reviewed_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
};
