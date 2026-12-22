#!/usr/bin/env bash
# Rehearse a logical restore only inside the disposable Actions service.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${TASKFLOW_EPHEMERAL_DB:-}" == 1 ]] || {
  echo "This rehearsal requires the ephemeral Actions service." >&2
  exit 1
}
[[ "${TASKFLOW_POSTGRES_CONTAINER:-}" =~ ^[a-f0-9]{12,64}$ ]] || {
  echo "Missing service container ID." >&2
  exit 1
}
container="$TASKFLOW_POSTGRES_CONTAINER"
dump="$(mktemp)"
trap 'rm -f "$dump"' EXIT
docker exec "$container" pg_dump -U taskflow_lab -Fc taskflow_load_test > "$dump"
docker exec "$container" createdb -U taskflow_lab -T template0 taskflow_restore_test
docker exec "$container" psql -U taskflow_lab -d taskflow_restore_test -v ON_ERROR_STOP=1 -c 'drop schema public cascade'
docker exec -i "$container" pg_restore -U taskflow_lab -d taskflow_restore_test --exit-on-error < "$dump"
result="$(docker exec "$container" psql -U taskflow_lab -d taskflow_restore_test -At -v ON_ERROR_STOP=1 -c "
  select (select count(*) from auth.users) = 10000
    and (select count(*) from public.tasks) = 30000
    and (select count(*) from pg_policies where schemaname='public' and policyname='Taskflow MFA assurance') = 6
    and not has_function_privilege('anon','public.taskflow_consume_budget(uuid,text)','EXECUTE');
")"
[[ "$result" == t ]] || { echo "Restored database verification failed." >&2; exit 1; }
echo "Synthetic database backup and restore verified."
