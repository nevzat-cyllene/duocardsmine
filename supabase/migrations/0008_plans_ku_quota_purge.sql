-- Multi-user plans + Kurmanji TTS usage counters.
-- Lifetime owner: nevzatkyak5@gmail.com → PREMIUM forever.
-- Everyone else → FREE (until paid upgrade is wired via admin/Stripe).
-- Purge cards for non-owner accounts so free test inboxes start empty.

create table if not exists public.usage_counters (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  period text not null,
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, period)
);

create index if not exists usage_counters_kind_period_idx
  on public.usage_counters(kind, period);

alter table public.usage_counters enable row level security;

drop policy if exists "users read own usage" on public.usage_counters;
create policy "users read own usage"
  on public.usage_counters for select
  using (auth.uid() = user_id);

drop policy if exists "users upsert own usage" on public.usage_counters;
create policy "users upsert own usage"
  on public.usage_counters for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Signup / profile bootstrap
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, plan)
  values (
    new.id,
    case
      when lower(coalesce(new.email, '')) = lower('nevzatkyak5@gmail.com') then 'PREMIUM'
      else 'FREE'
    end
  )
  on conflict (id) do update
    set plan = excluded.plan,
        updated_at = now();
  return new;
end;
$$;

-- Prevent free users from self-upgrading plan in the client.
create or replace function public.enforce_profile_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_email text;
begin
  select lower(email) into user_email from auth.users where id = new.id;
  if user_email = lower('nevzatkyak5@gmail.com') then
    new.plan := 'PREMIUM';
  else
    -- Paid upgrades will be written by a trusted server path later.
    -- Until then, non-owner accounts stay FREE.
    new.plan := 'FREE';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_enforce_plan on public.profiles;
create trigger profiles_enforce_plan
  before insert or update on public.profiles
  for each row execute function public.enforce_profile_plan();

-- Snap existing rows
update public.profiles p
set plan = 'PREMIUM',
    updated_at = now()
where p.id in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

update public.profiles p
set plan = 'FREE',
    updated_at = now()
where p.id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

-- Empty decks/cards for every account except the lifetime owner
delete from public.cards
where user_id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);

delete from public.decks
where user_id not in (
  select id from auth.users where lower(email) = lower('nevzatkyak5@gmail.com')
);
