-- Run this in the Supabase SQL Editor before signing in.
create table if not exists public.projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null check (char_length(name) between 1 and 80),
  color text not null check (color in ('violet','blue','amber','rose','teal','slate')),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  project_id text,
  priority text not null default 'Medium' check (priority in ('Low','Medium','High')),
  due_date date,
  completed boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  foreign key (user_id, project_id) references public.projects(user_id, id)
);
create index if not exists tasks_user_due_idx on public.tasks(user_id, due_date);
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
drop policy if exists "Own projects" on public.projects;
create policy "Own projects" on public.projects for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Own tasks" on public.tasks;
create policy "Own tasks" on public.tasks for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.projects, public.tasks to authenticated;

-- Server-side reminder functions use the service role.
grant select, insert, update, delete on public.projects, public.tasks to service_role;
