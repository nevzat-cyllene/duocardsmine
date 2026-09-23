-- WordNest initial private learning schema.
-- Run this migration in the Supabase SQL editor or with the Supabase CLI.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  native_language text not null default 'tr',
  target_language text not null default 'en',
  cefr_level text not null default 'B1',
  timezone text not null default 'Europe/Istanbul',
  plan text not null default 'PREMIUM' check (plan in ('FREE', 'PREMIUM')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  deck_id uuid references public.decks(id) on delete set null,
  target text not null,
  normalized_target text not null,
  translation text,
  definition text,
  part_of_speech text,
  phonetic text,
  example text,
  example_translation text,
  synonyms jsonb not null default '[]'::jsonb,
  collocations jsonb not null default '[]'::jsonb,
  common_mistakes jsonb not null default '[]'::jsonb,
  cefr_level text,
  usage_note text,
  notes text,
  source text,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists cards_user_target_unique on public.cards(user_id, deck_id, normalized_target);
create index if not exists decks_user_id_idx on public.decks(user_id);
create index if not exists cards_user_id_idx on public.cards(user_id);
create index if not exists cards_deck_id_idx on public.cards(deck_id);
create index if not exists cards_updated_at_idx on public.cards(updated_at desc);

create table if not exists public.card_progress (
  card_id uuid primary key references public.cards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'NEW' check (state in ('NEW', 'LEARNING', 'KNOWN', 'LEARNED')),
  review_box integer not null default 0 check (review_box between 0 and 6),
  due_at timestamptz,
  total_reviews integer not null default 0,
  correct_reviews integer not null default 0,
  incorrect_reviews integer not null default 0,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists card_progress_user_due_idx on public.card_progress(user_id, due_at);
create index if not exists card_progress_state_idx on public.card_progress(user_id, state);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  result text not null check (result in ('correct', 'incorrect', 'known', 'again')),
  direction text not null check (direction in ('target_to_native', 'native_to_target', 'listening')),
  previous_state text,
  new_state text,
  previous_box integer,
  new_box integer,
  next_due_at timestamptz,
  response_mode text,
  answer_text text,
  pronunciation_score numeric,
  created_at timestamptz not null default now()
);

create index if not exists reviews_user_created_idx on public.reviews(user_id, created_at desc);
create index if not exists reviews_card_idx on public.reviews(card_id, created_at desc);

create table if not exists public.ai_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid references public.cards(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.ai_threads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_threads_user_card_idx on public.ai_threads(user_id, card_id);
create index if not exists ai_messages_thread_idx on public.ai_messages(thread_id, created_at);

create table if not exists public.daily_stats (
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_date date not null,
  review_count integer not null default 0,
  learned_count integer not null default 0,
  points integer not null default 0,
  primary key (user_id, activity_date)
);

create table if not exists public.app_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_deck_id uuid references public.decks(id) on delete set null,
  learning_filters jsonb not null default '{}'::jsonb,
  theme text not null default 'system',
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  feature text not null,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.decks enable row level security;
alter table public.cards enable row level security;
alter table public.card_progress enable row level security;
alter table public.reviews enable row level security;
alter table public.ai_threads enable row level security;
alter table public.ai_messages enable row level security;
alter table public.daily_stats enable row level security;
alter table public.app_settings enable row level security;
alter table public.ai_usage enable row level security;

create policy "users manage own profiles" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "users manage own decks" on public.decks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own cards" on public.cards for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own progress" on public.card_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own reviews" on public.reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own threads" on public.ai_threads for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own messages" on public.ai_messages for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own stats" on public.daily_stats for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own settings" on public.app_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own usage" on public.ai_usage for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
