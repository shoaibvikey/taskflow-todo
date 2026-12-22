-- Run after schema.sql. Safe to run again on an existing Taskflow database.
alter table public.tasks add column if not exists kind text not null default 'task' check (kind in ('task','habit','course'));
alter table public.tasks add column if not exists habit_mode text check (habit_mode in ('build','quit'));
alter table public.tasks add column if not exists activity jsonb not null default '{}'::jsonb;
alter table public.tasks add column if not exists course jsonb;
alter table public.tasks add column if not exists reminder_time text check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.tasks add column if not exists reminder_lead integer not null default 0 check (reminder_lead between 0 and 1440);
create table if not exists public.push_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now(),
  primary key (user_id,endpoint)
);
create table if not exists public.notification_deliveries (
  user_id uuid not null,
  endpoint text not null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  occurrence date not null,
  created_at timestamptz not null default now(),
  primary key (user_id,endpoint,task_id,occurrence),
  foreign key (user_id,endpoint) references public.push_subscriptions(user_id,endpoint) on delete cascade
);
alter table public.push_subscriptions enable row level security;
alter table public.notification_deliveries enable row level security;
drop policy if exists "Own push subscriptions" on public.push_subscriptions;
create policy "Own push subscriptions" on public.push_subscriptions for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update,delete on public.push_subscriptions to authenticated;
-- Delivery records are accessible only to the server-side service role.

grant all on public.push_subscriptions, public.notification_deliveries to service_role;

-- Recurring task schedules
alter table public.tasks add column if not exists recurrence jsonb;
