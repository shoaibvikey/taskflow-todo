-- Run once in the Supabase SQL Editor for existing projects.
-- Keep removed default projects as archived rows so initial seeding cannot recreate them.
alter table public.projects add column if not exists archived_at timestamptz;

create or replace function public.remove_taskflow_project(project_id_to_remove text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in to remove a project';
  end if;

  update public.projects
    set archived_at = now()
    where user_id = current_user_id and id = project_id_to_remove and archived_at is null;
  if not found then
    raise exception 'Project not found';
  end if;

  update public.tasks set project_id = null
    where user_id = current_user_id and project_id = project_id_to_remove;
end;
$$;

revoke all on function public.remove_taskflow_project(text) from public, anon;
grant execute on function public.remove_taskflow_project(text) to authenticated;
