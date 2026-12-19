-- Run once on the confirmed Ghost Planner project in SQL Editor before enabling
-- the workflow. No access to account or journal data is required.
-- Set Actions repository variable SUPABASE_URL (https://<ref>.supabase.co)
-- and Actions secret SUPABASE_PUBLISHABLE_KEY (sb_publishable_... only).
-- Merge workflow into the default branch and run manually from Actions.
-- Confirm failure notifications. Scheduled runs can stop after 60 days of
-- public repo inactivity. Monitor missed checks separately. This check only
-- tests the Data API and database, not sign-in. Free plan pauses remain possible.
-- To remove, disable the workflow then drop function public.ghostplanner_health().
begin;
create function public.ghostplanner_health()
returns integer language sql stable security invoker
set search_path = ''
as $$ select 1 $$;
revoke all on function public.ghostplanner_health() from public, anon, authenticated;
grant execute on function public.ghostplanner_health() to anon;
commit;
