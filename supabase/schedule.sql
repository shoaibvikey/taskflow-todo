-- Run after deploying send-reminders and creating the Vault secrets below.
-- Enable pg_cron, pg_net and Vault in your Supabase project first.
-- In the SQL Editor, create secrets with your own values, for example
-- select vault.create_secret('https://PROJECT_REF.supabase.co', 'taskflow_project_url');
-- select vault.create_secret('YOUR_RANDOM_CRON_SECRET', 'taskflow_cron_secret');
-- The cron secret must match the CRON_SECRET Edge Function secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'taskflow-reminders',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='taskflow_project_url') || '/functions/v1/send-reminders',
      headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
        (select decrypted_secret from vault.decrypted_secrets where name='taskflow_cron_secret')),
      body := '{}'::jsonb
    );
  $job$
);
