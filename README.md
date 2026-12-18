# Taskflow

A responsive React to-do workspace with projects, due dates, priorities, search, completion tracking, and Supabase authentication and storage. Without Supabase credentials, the app opens a sample workspace saved in the current browser.

## Run locally

Install Node.js 22 or newer, then run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm run build` to produce the static site in `dist`, and `npm run preview` to preview that build.

## Connect Supabase

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor. The tables use row-level security to restrict access to each signed-in user's records.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key (or legacy anon key) from your project settings.
4. In Authentication URL Configuration, add your local URL and deployed site URL to the redirect allowlist. Set the deployed URL as the Site URL for production.
5. Restart the development server. Use the sign-in icon in the sidebar to create an account or sign in.

Never put a service-role key or OAuth client secret in a Vite environment variable. Vite variables are included in the browser bundle. Local sample tasks stay in the browser and are separate from the signed-in account.

## GitHub sign-in (optional)

Follow the [Supabase GitHub Auth guide](https://supabase.com/docs/guides/auth/social-login/auth-github). Register a GitHub OAuth App with the Supabase callback URL shown in the GitHub provider settings. Enter the GitHub client ID and secret in Supabase Authentication > Providers > GitHub and enable the provider. Set `VITE_GITHUB_AUTH_ENABLED=true` in your environment and rebuild. The app then shows a GitHub sign-in button.

## Deploy on GitHub Pages

1. Push this project to a GitHub repository with a `main` branch.
2. In repository Settings > Pages, choose GitHub Actions as the source.
3. In Settings > Secrets and variables > Actions > Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Optionally add `VITE_GITHUB_AUTH_ENABLED` with value `true` after configuring the provider.
4. Push to `main` or run the Deploy to GitHub Pages workflow manually.
5. Add the resulting Pages URL to the Supabase redirect allowlist.

The workflow builds and publishes `dist`. The app uses relative asset paths and works under a repository subdirectory. Without the variables, the published site runs in local workspace mode.

## References

- [GitHub Pages publishing with Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
