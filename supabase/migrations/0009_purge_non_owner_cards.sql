-- RUN IN SUPABASE SQL EDITOR (required).
-- Deletes every card/deck that does NOT belong to nevzatkyak5@gmail.com.
-- Safe to re-run.

delete from public.cards
where user_id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

delete from public.decks
where user_id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

update public.profiles p
set plan = 'PREMIUM', updated_at = now()
where p.id in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

update public.profiles p
set plan = 'FREE', updated_at = now()
where p.id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);
