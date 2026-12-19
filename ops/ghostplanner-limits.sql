-- Ghost Planner: server-enforced limits on public-facing writes (reviews, reports, new road trips).
-- Additive: one private log table and one trigger function in gp_internal. No existing rows change.
-- Applies to signed-in website users only. The dashboard and service role are not limited.
-- Remove with: drop trigger gp_limit on public.gp_reviews; drop trigger gp_limit on public.gp_reports;
--              drop trigger gp_limit on public.gp_trips; drop function gp_internal.limit_writes(); drop table gp_internal.write_log;
create table gp_internal.write_log(user_id uuid not null, kind text not null, at timestamptz not null default now());
create index write_log_user on gp_internal.write_log(user_id, kind, at desc);
revoke all on gp_internal.write_log from public, anon, authenticated;

create function gp_internal.limit_writes() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_kind text := case tg_table_name when 'gp_reviews' then 'review' when 'gp_reports' then 'report' else 'trip' end;
  v_hour int := case tg_table_name when 'gp_trips' then 60 else 10 end;
  v_day int := case tg_table_name when 'gp_trips' then 300 else 30 end;
  v_recent int; v_today int;
begin
  if v_uid is null then return new; end if; -- dashboard, service role and migrations
  select count(*) filter (where w.at > now() - interval '1 hour'), count(*) into v_recent, v_today
    from gp_internal.write_log w where w.user_id = v_uid and w.kind = v_kind and w.at > now() - interval '1 day';
  if v_recent >= v_hour or v_today >= v_day then
    raise exception 'Too many % changes in a short time. Please try again later.', v_kind using errcode = 'P0001';
  end if;
  if v_kind = 'trip' and (select count(*) from public.gp_trips t where t.user_id = v_uid) >= 500 then
    raise exception 'Too many road trips saved. Delete some old ones first.' using errcode = 'P0001';
  end if;
  insert into gp_internal.write_log(user_id, kind) values (v_uid, v_kind);
  delete from gp_internal.write_log w where w.user_id = v_uid and w.at < now() - interval '2 days';
  return new;
end $$;
revoke all on function gp_internal.limit_writes() from public, anon, authenticated;

create trigger gp_limit before insert or update of alias, rating, experience, story on public.gp_reviews for each row execute function gp_internal.limit_writes();
create trigger gp_limit before insert on public.gp_reports for each row execute function gp_internal.limit_writes();
create trigger gp_limit before insert on public.gp_trips for each row execute function gp_internal.limit_writes();
