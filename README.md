# Taskflow

A React task workspace for daily habits, YouTube course challenges, and reminders. The web app runs on GitHub Pages and requires Supabase Auth and Postgres for sign-in and workspace access.

## Features

- Sign in or create an account with Google or with email and password.
- Open **My profile** from the sidebar or tap your name or initials on mobile to edit your display name, change your password or sign out. The sign-in screen also offers email recovery through **Forgot password?**.
- One-off tasks with priorities, due dates, reminders and activity history.
- Build and quit habits automatically count each day at local midnight from the start date, even while Taskflow is closed. Mark a miss or slip to break the streak, or select a past day on the calendar to correct it.
- YouTube video and playlist challenges. Choose videos per day, hours per day or a finish-in-days goal. Whole-video plans distribute lessons in playlist order, and hour plans can split long videos into segments. Today's and missed assignments appear in the task list. Play opens an embedded YouTube player in Taskflow. Mark each video or segment watched to update progress.
- Installable web app with an offline shell. Browser notifications can work while the app is open. Supabase-scheduled Web Push can deliver when it is closed.
- An Android home screen widget companion in `android/` that displays today's tasks. It refreshes on demand and approximately every 30 minutes, subject to Android scheduling.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
npm test
```

Copy `.env.example` to `.env.local` and set the public values below to connect a project. Restart Vite after changing them.

```text
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
VITE_GOOGLE_AUTH_ENABLED=false
VITE_VAPID_PUBLIC_KEY=YOUR_VAPID_PUBLIC_KEY
```

Only publishable/anon and VAPID **public** keys belong in the web build. Never put a service role key, VAPID private key, Google API key or cron secret in Vite variables or Git.

## Supabase setup

1. Create or select a Supabase project. In SQL Editor, run `supabase/schema.sql`, then `supabase/features.sql`. Both can be rerun on an existing Taskflow project.
2. In Authentication settings, enable email sign-in and add your app URL to the redirect allowlist. For this deployment use `https://shoaibvikey.github.io/taskflow-todo/`. Add your local development URL if needed.
3. Copy the project URL and publishable/anon key into your local environment. For GitHub Pages add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as repository **Actions variables**, then rerun the Pages workflow.
4. Sign in on the Taskflow welcome screen. Previously saved local browser tasks remain in browser storage and are separate from signed-in account tasks.

### Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** client. Use the site origin (here `https://shoaibvikey.github.io`) as an authorized JavaScript origin. Add the exact Supabase Google provider callback URL (`https://PROJECT_REF.supabase.co/auth/v1/callback`) as an authorized redirect URI.
2. In **Supabase → Authentication → Sign In / Providers → Google**, enable Google and save the client ID and secret. Keep the secret exclusively in the provider configuration. Leave nonce checks enabled and require an email address.
3. Confirm the app return URL, including its subdirectory, is in the Supabase redirect allowlist. Review the public privacy policy and its support contact for your deployment. Link the site home page and its `privacy.html` in Google Auth Platform → Branding and publish the consent screen for external users when ready. Taskflow requests only the default sign-in permissions.
4. Set `VITE_GOOGLE_AUTH_ENABLED=true` locally or in the repository's Actions variables and rebuild. Both **Sign in** and **Create account** use the same **Continue with Google** flow. Leave the flag off for projects without Google configured.

### Profiles and passwords

Display names are stored in Supabase Auth user metadata. Accounts created before the name field was added can set a name from **My profile**. New passwords must be at least eight characters and meet the project’s password policy. Existing users can still sign in with older passwords.

Password changes verify the current password against Supabase Auth. Recovery emails use the app URL configured above. Keep the confirmation link in the Supabase reset password template so the app receives a recovery session. No extra database tables are required.

### Branded confirmation email

The HTML template is in `supabase/templates/confirm-signup.html`. In the hosted Supabase dashboard, configure a custom SMTP sender, then open **Authentication → Emails → Confirm sign up** and set the subject to **Confirm your Taskflow account**. Paste the template as HTML. Set the sender name to **Taskflow** in the SMTP configuration.

New Free plan projects using Supabase's built-in email service cannot edit hosted templates. Custom SMTP, a Send Email hook, or a paid plan is required. The template includes a remotely hosted Taskflow logo, so some email clients may hide it until images are enabled.

### YouTube import and focus music

1. Enable YouTube Data API v3 in a Google Cloud project and create an API key restricted to that API.
2. Set `YOUTUBE_API_KEY` as a Supabase Edge Function secret.
3. Deploy `youtube-import` using the Supabase CLI. Signed-in users can then import public videos and playlists of up to 1,000 entries. Unavailable videos are omitted. Manual totals are available without an API key and estimate equal video lengths.
4. Deploy the authenticated `music-search` function with the same secret. It searches embeddable YouTube music videos on explicit submission. A per-worker burst limit complements Google's shared project quota. Check quota usage before wider rollout.

In Focus timer, search for music or paste a public YouTube or YouTube Music song or playlist link. A watch link with a video ID selects the song. Use the playlist's own share link for the full list. Tap + to queue tracks and use Queue to save a named playlist in this browser. Loading a playlist replaces the current queue. Saved playlists are specific to the signed-in user on this device. Private YouTube libraries are not accessed.

With Sync with timer enabled, the first queued track starts when you start focusing. Pausing or resetting the timer or reaching a break pauses the music. Resuming focus restarts only music the timer paused. Leaving the view stops playback. Keep the player visible and use its play button if the browser blocks automatic playback.

Embedded playback uses YouTube's privacy-enhanced player. Videos that disallow embedding may be unavailable. YouTube may display its own branding, links and ads. Manually entered totals have no video IDs for playback.

### Background reminders

Generate a VAPID key pair and a random scheduler secret once:

```sh
node scripts/generate-push-keys.mjs > .env.push.local
```

Add `VAPID_SUBJECT=mailto:YOUR_EMAIL` to that local file. Set the values in it as Edge Function secrets. Set `VITE_VAPID_PUBLIC_KEY` to the same public key in GitHub Actions variables and rebuild. Keep the private key and `CRON_SECRET` out of Git.

Deploy `send-reminders`. Enable pg_cron, pg_net and Vault. Create Vault secrets named `taskflow_project_url` and `taskflow_cron_secret` containing the project URL and the same `CRON_SECRET`, then run `supabase/schedule.sql`. The scheduler checks once per minute and sends only within a five-minute window. Sign in on the phone, open **Reminders**, and enable background push. Set a reminder time on each task, habit or challenge. Delivery depends on browser permissions, network access and device power settings.

Example CLI commands after installing and signing in to the Supabase CLI:

```sh
supabase link --project-ref PROJECT_REF
supabase secrets set --env-file .env.push.local
supabase functions deploy youtube-import
supabase functions deploy music-search
supabase functions deploy send-reminders
```

Set `YOUTUBE_API_KEY` through the dashboard or a local ignored secrets file as well. The scheduler endpoint authenticates requests using the private cron secret. User data is protected by row-level security. Web Push sends encrypted payloads to the browser's push service.

## Nothing Phone and Android widget

In Chrome, use **Add to Home screen** or **Install app** for the web app. This provides an app icon and offline access after the first successful load.

For a launcher widget, install the Taskflow Widget APK from the repository's releases, open it, and enter your Supabase project URL, publishable/anon key and account email/password. The app stores session tokens encrypted with Android Keystore and does not store the password. Long-press the launcher, choose **Widgets**, and add **Taskflow Today**. Tap its refresh control for an immediate update. The widget requires a configured Supabase account and does not edit tasks.

The distributed APK is a debug-signed build. Review the source and Android's install prompt before installing. To build locally, install Android SDK 35 and JDK 17 or newer, then run:

```sh
cd android
./gradlew :app:assembleDebug
```

The APK is at `app/build/outputs/apk/debug/app-debug.apk`. For ongoing distribution, use a stable private release signing key.

### Workspace tools

Apply `supabase/workspace-tools.sql` in the Supabase SQL Editor after the existing schema and feature migrations. It creates account-scoped focus history and scheduling preferences with row-level security.

The left-side Workspace navigation provides a task-linked Pomodoro timer, smart scheduling and weekly analytics. Automatic scheduling moves unfinished regular tasks with past due dates to today when the workspace is open or next opened. Habits and courses retain their schedules. Focus timer state and duration preferences are stored on the current device. Completed sessions and the automatic scheduling preference sync through Supabase when the migration is applied. Without it, history and preferences remain on the device.

## Deployment

Push to `main` to build and deploy GitHub Pages. In repository Settings → Pages, choose GitHub Actions. A custom domain requires updating the Supabase redirect allowlist. Optionally enable GitHub OAuth in Supabase and set `VITE_GITHUB_AUTH_ENABLED=true`.

## Checks

See [Security and production operations](docs/security.md) for security controls, deployment and launch checks.
See [Launch readiness](docs/launch-readiness.md) for load testing and operational checks.

```sh
npm test
npm run build
deno check --node-modules-dir=none supabase/functions/youtube-import/index.ts supabase/functions/music-search/index.ts supabase/functions/send-reminders/index.ts
deno test --node-modules-dir=none tests/push.test.ts
```

The Deno push test uses a simulated push endpoint and checks encryption and signing. Live imports, cloud sync and notification delivery require the configured services above.

## References

- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)
- [Scheduling Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)
- [YouTube Data API](https://developers.google.com/youtube/data)

## DSA practice

The DSA practice workspace links public LeetCode and CodeChef usernames. It shows combined and per-platform activity, streaks, daily goals, solved totals when available, and manual problem logs. Linked profiles refresh automatically when Taskflow loads for a signed-in account. Use Sync to refresh again while the app is open.

Public profile access is subject to platform privacy settings and availability. LeetCode uses its public-facing GraphQL endpoint and CodeChef uses the public profile calendar embedded in its page. Both formats may change. CodeChef activity can include code runs. These connections do not authenticate ownership or access premium content. Manual logs remain available if sync fails.

To enable live sync and account storage on an existing Supabase project

1. Run `supabase/dsa-practice.sql` in the project's SQL Editor.
2. Sign in to the Supabase CLI with `npx supabase login`.
3. Deploy the function with `npx supabase functions deploy dsa-sync --project-ref PROJECT_REF`.

Replace `PROJECT_REF` with the project reference from the Supabase dashboard. The function requires a signed-in Taskflow session. No platform passwords or API keys are needed. Until the table is configured, practice changes are kept on the device. Pending device changes are uploaded when cloud storage becomes available.


### Recurring tasks and app updates

Apply `supabase/task-recurrence.sql` to existing databases before deploying the updated app. Deploy `send-reminders` with its shared recurrence module for background notifications. The task form supports daily, weekly, monthly and yearly schedules, intervals, selected months, weekday patterns and an optional end date. Dates absent from a month are skipped. Each occurrence has a separate completion record.

The workspace refreshes when opened, focused or brought back online, and every two minutes while visible. The header refresh button fetches workspace data on demand. Installed web apps check for updates when focused. A new version reloads automatically when no form is open and the focus view is inactive. The update banner lets you reload when ready.

### Health journal

Open Health → Health settings and enter age, equation option, height, weight and activity level. BMI, estimated maintenance and an intake target are calculated automatically. The editable starting deficit is 250 kcal/day. Choose 0 for maintenance or select a personal target if preferred. Estimates can be paused in settings.

Log meals by searching foods and entering portion weights in grams, or enter calories or macronutrients manually. The food lookup uses the bundled [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/) data. Food values are estimates and recipes can vary. The catalog loads when the meal search is opened. Rebuild it with `python3 scripts/build-food-catalog.py PATH_TO_USDA_CSV_ZIP`.

Select a date to see its estimated balance. Mark a day complete after logging all meals to include it in the seven-day balance. Editing a meal reopens the day. Weight check-ins update BMI and future estimates. Saved daily estimates remain available when settings change. Older days without a saved estimate use current settings.

The estimate uses the [Mifflin–St Jeor](https://ajcn.nutrition.org/article/S0002-9165%2823%2916698-6/fulltext) resting-energy equation and an approximate activity multiplier. [BMI is a screening measure](https://www.cdc.gov/bmi/about/index.html). These estimates do not measure calories burned or provide a medical recommendation. Fasting may be unsafe for some people. Consult a healthcare professional before starting if you have a relevant medical condition or take medication. Start and end a fast from the timer, or edit its timestamps in the history.

Health entries are stored locally per account by default. Export and import create and restore a JSON file. For optional account backups, apply `supabase/health-journal.sql` after `supabase/security-hardening.sql`. Backups require explicit confirmation and can be deleted separately. Local journal data and exported files are not encrypted by Taskflow.
