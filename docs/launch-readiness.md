# Launch readiness

## Automated checks

The public health workflow checks the website shell and CSP and confirms that all four Edge Functions deny anonymous requests. It runs hourly and can be started manually from GitHub Actions. Enable GitHub Actions failure notifications for the responsible maintainers. Scheduled runs can be delayed and do not cover signed-in workflows.

The **Isolated PostgreSQL load test** workflow starts a disposable PostgreSQL service. Run it manually from Actions. It seeds 10,000 synthetic accounts with three tasks each, checks ownership and MFA enforcement, then dispatches a burst of reads and 20% writes through a 48-connection pool. It also checks the shared API budget under contention. The JSON report is attached to the workflow run. The workflow also dumps the synthetic database and restores it to a second disposable database, checking row counts and security policies.

The benchmark measures database transactions with simulated Auth claims. It does not measure 10,000 simultaneous browsers, hosted Supabase Auth, PostgREST, network latency, Edge Functions, or production capacity. The test never accepts a production URL.

For a local PostgreSQL 16+ installation, run the following with `PG_BIN` pointing to its bin directory.

```sh
PG_BIN=/path/to/postgresql/bin npm run test:load:local
```

The script creates a temporary cluster with a private Unix socket and no TCP listener, then removes it after stopping it. `LOAD_USERS` and `LOAD_CONNECTIONS` adjust the synthetic workload. Some sandboxes prohibit PostgreSQL shared memory, in which case use the Actions workflow.

## Capacity and security gates

Before launch, use a separate Supabase staging project with synthetic accounts to exercise actual sign-in, MFA, password recovery, task edits, reminders and API failures. Test realistic arrival rates and session durations with a load tool. Measure p95/p99 latency, error rates, database connections, CPU, memory, disk I/O, lock waits and Edge Function quotas. Increase load gradually and stop if error rates rise. Set capacity targets from the product's expected workload.

The app spreads automatic workspace refreshes over 90–150 seconds and backs off after failures. Each active workspace still makes multiple requests per refresh. Public coding sync and YouTube search have shared global limits. A large synchronized rollout can exhaust these limits, so plan provider quotas, caching and a durable background queue before expecting uninterrupted sync at 10,000 concurrent users.

## Operations

- In Supabase, review Security and Performance Advisors, confirm email verification and MFA settings, and test a backup restore in a separate project. The public RLS auto-enable function is an event trigger. The authenticated assurance function is intentionally callable by the policies. Server-only tables have RLS enabled without client policies. The current Free plan shows no project backups. Leaked-password protection requires Pro. Arrange an appropriate backup strategy and plan before launch. The isolated restore rehearsal does not verify a production backup. Confirm backup retention and recovery targets for the current plan.
- Configure alerts for Auth failures, database resource saturation, connection pressure, Edge Function errors and external API quota exhaustion. Assign an on-call owner and test alert delivery.
- Protect `main` with required verification checks and review access to GitHub and Supabase. Keep service-role, VAPID and cron secrets in the appropriate secret stores.
- Review the hourly health workflow failures and investigate through service logs. Roll back the frontend by reverting the relevant commit. Review database migrations before rollback and preserve user data.
- Arrange an independent penetration test before a paid launch. Automated checks cover selected access-control paths and cannot certify the whole service.
