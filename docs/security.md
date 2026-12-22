# Security and production operations

## Protections

- Supabase row-level security restricts workspace records to their owner. Accounts with a verified MFA factor must use an AAL2 session for workspace access.
- Profile settings support TOTP enrollment and removal. Keep a backup authenticator available. Supabase account recovery and support procedures remain necessary for lost authenticators.
- Edge Functions validate access tokens with Supabase Auth, enforce MFA for enrolled accounts, restrict browser origins, bound request and upstream response sizes, and avoid exposing upstream errors.
- Shared database budgets limit per-user and global API usage across function instances. YouTube search allows 6 requests per user per minute and 80 per day globally. Imports share an 8,000-unit daily budget, with a conservative 41-unit charge for playlists. DSA sync allows 12 per user per minute and 120 globally per minute.
- Push endpoints and keys are validated. The reminder endpoint requires its private scheduler secret. Notification delivery records and API budgets are server-only.
- The production web build includes a Content Security Policy and referrer policy. GitHub Pages does not provide custom response headers for HSTS or frame-ancestors. Use a hosting layer supporting security headers if those are required.

## Deployment

Apply the existing schema and feature migrations, then run `supabase/security-hardening.sql` in a staging project before production. The migration is transactional. It validates existing focus-session ownership links and stops if inconsistent records exist. Investigate and repair such links before retrying. Payload constraints use NOT VALID to preserve existing records while checking new writes.

Deploy all four functions after the migration. Keep JWT verification enabled for the three user-facing functions and disabled for the cron-only reminder function, which checks its own secret.

```sh
supabase functions deploy dsa-sync
supabase functions deploy music-search
supabase functions deploy youtube-import
supabase functions deploy send-reminders --no-verify-jwt
```

Set `TASKFLOW_ALLOWED_ORIGINS` to a comma-separated list of additional exact HTTPS origins if hosting elsewhere. The default permits the Taskflow GitHub Pages origin. Local development origins must be explicitly listed. Update the build CSP when using a custom Supabase domain.

## Release checks

```sh
npm ci
npm test
npm run test:security
npm audit --audit-level=high
npm run build
deno check --no-lock --node-modules-dir=none supabase/functions/{dsa-sync,music-search,youtube-import,send-reminders}/index.ts
deno test --no-lock --node-modules-dir=none tests/push.test.ts
deno test --no-lock --node-modules-dir=none --allow-env tests/edge-security.test.ts
```

The database tests run the migrations against PostgreSQL in PGlite with simulated Auth roles and claims. They cover tenant isolation, MFA assurance, server-only privileges, ownership links, quotas and input limits. Helper tests cover origin checks, token shape, bounded streams, push destinations and secret comparison. These checks do not replace testing against the hosted Auth service or an independent penetration test.

## Launch checklist

- In Supabase Auth, require email confirmation, configure production SMTP and rate limits, enable TOTP MFA, and review password and session settings. Test signup, recovery and MFA with a test account.
- Restrict the YouTube API key to the required API, keep service-role and VAPID private keys and cron secrets out of the client, and rotate exposed credentials.
- Enable database backups and test restoration. Monitor Auth failures, Edge Function errors, quota usage and database capacity. Review Supabase security advisors after schema changes.
- Protect the main branch and require the verification workflow. Load-test realistic usage and establish capacity and alert thresholds before a paid launch. The current limits do not guarantee 10,000 concurrent users.
- The Android widget currently uses password sign-in and needs an MFA challenge flow to access accounts with a verified factor.
