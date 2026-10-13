-- Idempotent: SRS boxes are 0–7. If 0005 never ran in production, box 7
-- (LEARNED) updates fail the old 0–6 check and the UI shows
-- "Progress could not be saved".
alter table public.card_progress
  drop constraint if exists card_progress_review_box_check;

alter table public.card_progress
  add constraint card_progress_review_box_check
  check (review_box between 0 and 7);
