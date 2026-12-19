-- Apply to the Taskflow Supabase project.
create table if not exists public.dsa_practice (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.dsa_practice enable row level security;
drop policy if exists "Own DSA practice" on public.dsa_practice;
create policy "Own DSA practice" on public.dsa_practice for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.dsa_practice to authenticated;
