-- Per-card study language: new cards follow the user's current target language;
-- existing cards stay English (default) as they were entered.

alter table public.cards
  add column if not exists study_language text not null default 'en';

update public.cards
set study_language = 'en'
where study_language is null or study_language = '';

create index if not exists cards_user_study_language_idx
  on public.cards (user_id, study_language);

-- Allow the same headword in different study languages.
drop index if exists cards_user_target_unique;
create unique index if not exists cards_user_study_target_unique
  on public.cards (user_id, study_language, normalized_target);
