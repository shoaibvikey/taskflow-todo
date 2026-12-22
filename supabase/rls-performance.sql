-- Apply after security-hardening.sql. Preserve owner checks while evaluating
-- auth.uid() once per statement, rather than once per candidate row.
begin;
alter policy "Own projects" on public.projects
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Own tasks" on public.tasks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Own push subscriptions" on public.push_subscriptions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Own focus sessions" on public.focus_sessions
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Own workspace settings" on public.workspace_settings
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Own DSA practice" on public.dsa_practice
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
