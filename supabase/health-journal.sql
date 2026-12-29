-- Optional, private account backups for the Health journal.
-- Apply after security-hardening.sql. Safe to run more than once.
begin;
create table if not exists public.health_journals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  journal jsonb not null check (jsonb_typeof(journal) = 'object' and octet_length(journal::text) <= 1000000),
  revision uuid not null,
  updated_at timestamptz not null default now()
);
alter table public.health_journals enable row level security;
revoke all on public.health_journals from public, anon, authenticated;
grant select, insert, update, delete on public.health_journals to authenticated;
drop policy if exists "Own health journal" on public.health_journals;
create policy "Own health journal" on public.health_journals for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Taskflow MFA assurance" on public.health_journals;
create policy "Taskflow MFA assurance" on public.health_journals as restrictive for all to authenticated
  using ((select public.taskflow_has_required_aal())) with check ((select public.taskflow_has_required_aal()));
commit;
