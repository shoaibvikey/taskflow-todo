-- Apply after security-hardening.sql. Cover foreign keys used during deletes
-- and updates. For large installations, build these indexes concurrently
-- outside a transaction during a maintenance window.
create index if not exists tasks_owner_project_idx on public.tasks(user_id, project_id);
create index if not exists focus_sessions_task_idx on public.focus_sessions(task_id);
create index if not exists focus_sessions_owner_task_idx on public.focus_sessions(user_id, task_id);
create index if not exists notification_deliveries_task_idx on public.notification_deliveries(task_id);
