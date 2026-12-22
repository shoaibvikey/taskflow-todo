-- Apply before deploying the recurring task interface.
alter table public.tasks add column if not exists recurrence jsonb;
