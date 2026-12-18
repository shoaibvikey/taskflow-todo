-- Apply after schema.sql. Safe to run more than once.
create table if not exists public.focus_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  task_title text not null default '',
  duration_seconds integer not null check (duration_seconds > 0),
  started_at timestamptz not null,
  completed_at timestamptz not null
);
create index if not exists focus_sessions_user_completed_idx on public.focus_sessions(user_id, completed_at);
create table if not exists public.workspace_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  auto_reschedule boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.focus_sessions enable row level security;
alter table public.workspace_settings enable row level security;
drop policy if exists "Own focus sessions" on public.focus_sessions;
create policy "Own focus sessions" on public.focus_sessions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Own workspace settings" on public.workspace_settings;
create policy "Own workspace settings" on public.workspace_settings for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.focus_sessions, public.workspace_settings to authenticated;
