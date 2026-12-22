-- Apply after schema.sql, features.sql, project-removal.sql, workspace-tools.sql
-- and dsa-practice.sql. Run in a staging project first.
begin;

-- Only the server may consume shared limits. Fixed windows are atomic across workers.
create table if not exists public.taskflow_api_budgets (
  operation text not null,
  subject text not null,
  window_start timestamptz not null,
  used integer not null check (used > 0),
  primary key (operation, subject, window_start)
);
create index if not exists taskflow_api_budgets_window_idx on public.taskflow_api_budgets(window_start);
alter table public.taskflow_api_budgets enable row level security;
revoke all on public.taskflow_api_budgets from public, anon, authenticated;
grant select, insert, update, delete on public.taskflow_api_budgets to service_role;

create or replace function public.taskflow_consume_budget(p_user uuid, p_operation text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  per_min integer;
  global_limit integer;
  cost integer := 1;
  global_window timestamptz;
  minute_window timestamptz := date_trunc('minute', now());
  consumed integer;
begin
  if p_user is null then return false; end if;
  case p_operation
    when 'dsa-sync' then
      per_min := 12; global_limit := 120;
      global_window := minute_window;
    when 'music-search' then
      per_min := 6; global_limit := 80;
      global_window := date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
    when 'youtube-video' then
      per_min := 3; global_limit := 8000;
      global_window := date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
    when 'youtube-playlist' then
      per_min := 3; global_limit := 8000; cost := 41;
      global_window := date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
    else return false;
  end case;

  insert into public.taskflow_api_budgets as b(operation,subject,window_start,used)
    values (p_operation, p_user::text, minute_window, 1)
    on conflict (operation,subject,window_start) do update set used=b.used+1
      where b.used < per_min
    returning used into consumed;
  if consumed is null then return false; end if;

  -- Video and playlist imports share one YouTube general-quota budget.
  insert into public.taskflow_api_budgets as b(operation,subject,window_start,used)
    values (case when p_operation in ('youtube-video','youtube-playlist') then 'youtube-import' else p_operation end,
      'global', global_window, cost)
    on conflict (operation,subject,window_start) do update set used=b.used+cost
      where b.used+cost <= global_limit
    returning used into consumed;
  if consumed is null then return false; end if;

  -- Bounded, occasional cleanup keeps old windows from accumulating.
  if random() < 0.01 then
    delete from public.taskflow_api_budgets where window_start < now() - interval '3 days';
  end if;
  return true;
end;
$$;
revoke all on function public.taskflow_consume_budget(uuid,text) from public, anon, authenticated;
grant execute on function public.taskflow_consume_budget(uuid,text) to service_role;

-- Enrolled users must use an AAL2 session for workspace data. No factor is
-- required for accounts that have not opted in.
create or replace function public.taskflow_has_required_aal()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    coalesce(auth.jwt()->>'aal','aal1') = 'aal2' or
    not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
  );
$$;
revoke all on function public.taskflow_has_required_aal() from public, anon;
grant execute on function public.taskflow_has_required_aal() to authenticated, service_role;

-- Keep the existing owner policies and add a restrictive assurance policy.
do $$
declare t text;
begin
  foreach t in array array['projects','tasks','focus_sessions','workspace_settings','dsa_practice','push_subscriptions'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select, insert, update, delete on public.%I to authenticated',t);
    execute format('drop policy if exists "Taskflow MFA assurance" on public.%I',t);
    execute format('create policy "Taskflow MFA assurance" on public.%I as restrictive for all to authenticated using ((select public.taskflow_has_required_aal())) with check ((select public.taskflow_has_required_aal()))',t);
  end loop;
end $$;
revoke all on public.notification_deliveries from public, anon, authenticated;
grant all on public.notification_deliveries to service_role;

-- Prevent linking a focus session to another user's task.
create unique index if not exists tasks_owner_id_unique on public.tasks(user_id,id);
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conname='focus_sessions_owned_task_fk' and conrelid='public.focus_sessions'::regclass) then
    alter table public.focus_sessions add constraint focus_sessions_owned_task_fk
      foreign key (user_id,task_id) references public.tasks(user_id,id) on delete set null (task_id) not valid;
  end if;
end $$;
-- Existing inconsistent links are reported by validation, and are never deleted.
alter table public.focus_sessions validate constraint focus_sessions_owned_task_fk;

-- Bound user-controlled stored payloads. NOT VALID preserves legacy rows while
-- enforcing the limits on new writes. Review legacy rows before validation.
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conname='taskflow_task_payload_size' and conrelid='public.tasks'::regclass) then
    alter table public.tasks add constraint taskflow_task_payload_size check (
      octet_length(notes) <= 20000 and octet_length(activity::text) <= 1000000 and
      octet_length(coalesce(course::text,'')) <= 1000000 and octet_length(coalesce(recurrence::text,'')) <= 16000
    ) not valid;
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname='taskflow_dsa_payload_size' and conrelid='public.dsa_practice'::regclass) then
    alter table public.dsa_practice add constraint taskflow_dsa_payload_size check (octet_length(state::text) <= 1000000) not valid;
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname='taskflow_push_shape' and conrelid='public.push_subscriptions'::regclass) then
    alter table public.push_subscriptions add constraint taskflow_push_shape check (
      length(endpoint) <= 2048 and endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-zA-Z0-9.-]+[.]notify[.]windows[.]com)/[^[:space:]]+$'
      and jsonb_typeof(keys)='object' and coalesce(keys->>'p256dh','') ~ '^[A-Za-z0-9_-]{87}$'
      and coalesce(keys->>'auth','') ~ '^[A-Za-z0-9_-]{22}$' and length(timezone) <= 100
    ) not valid;
  end if;
end $$;
commit;
