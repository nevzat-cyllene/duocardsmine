-- In-app support / complaint inbox (no contact details shown in the UI).
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  user_email text,
  kind text not null check (kind in ('complaint', 'suggestion', 'request', 'wrong_definition')),
  message text not null,
  word text,
  definition text,
  ui_language text,
  native_language text,
  study_language text,
  created_at timestamptz not null default now()
);

create index if not exists support_messages_created_at_idx
  on public.support_messages (created_at desc);

alter table public.support_messages enable row level security;

-- Learners may insert their own tickets; nobody reads via client (owner uses SQL / email / WhatsApp).
drop policy if exists "support_insert_own" on public.support_messages;
create policy "support_insert_own"
  on public.support_messages
  for insert
  to authenticated
  with check (auth.uid() = user_id);
