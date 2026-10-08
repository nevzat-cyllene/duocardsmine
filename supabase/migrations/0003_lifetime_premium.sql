-- Lifetime PREMIUM for the owner account.
update public.profiles
set plan = 'PREMIUM',
    updated_at = now()
where id in (
  select id from auth.users
  where lower(email) = lower('nevzatkyak5@gmail.com')
);

-- New signups with this email are always PREMIUM.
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
      else 'PREMIUM'
    end
  )
  on conflict (id) do update
    set plan = excluded.plan,
        updated_at = now();
  return new;
end;
$$;
