-- New accounts start on FREE (lifetime owner stays PREMIUM).
-- Existing users are left unchanged so nobody is silently downgraded.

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
