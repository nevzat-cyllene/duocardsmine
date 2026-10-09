-- SRS uses boxes 0–7 (8 intervals). Initial schema capped at 6 and blocked LEARNED.
alter table public.card_progress
  drop constraint if exists card_progress_review_box_check;

alter table public.card_progress
  add constraint card_progress_review_box_check
  check (review_box between 0 and 7);
