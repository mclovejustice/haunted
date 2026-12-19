-- Run as postgres in a controlled SQL session AFTER both scripts. No persistent test users.
begin;
do $$ declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); rid uuid;
begin
insert into auth.users(id) values(a),(b);
perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text,true);
set local role authenticated;
insert into public.gp_places(site,venue_id,notes) values('uk',1,'private A'),('us',1,'private B');
insert into public.gp_journals(site,notes) values ('us','private');
insert into public.gp_trips(site,title,venue_ids) values('us','Smoke test',array[1,2]);
begin
insert into public.gp_trips(site,title,venue_ids) values('us','Invalid',array[999999]);
raise exception 'accepted invalid route';
exception when raise_exception then if sqlerrm<>'Unknown stop' then raise; end if; end;
insert into public.gp_reviews(site,venue_id,rating,alias,visit_confirmed,story,experience) values('us',1,4,'Test',true,'No activity observed','none') returning id into rid;
if exists(select from public.gp_public_reviews where id=rid) then raise exception 'unmoderated'; end if;
begin
update public.gp_reviews set status='approved' where id=rid;
raise exception 'self approved'; exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text,true);
if exists(select from public.gp_places) or exists(select from public.gp_reviews) or exists(select from public.gp_journals) or exists(select from public.gp_trips) then raise exception 'leak';end if;
update public.gp_places set notes='unauthorised' where user_id=a;
if found then raise exception 'cross update';end if;
reset role;
update public.gp_reviews set status='approved' where id=rid;
set local role anon;
if public.ghostplanner_health()<>1 or not exists(select from public.gp_public_reviews where id=rid) then raise exception 'not visible';end if;
begin perform 1 from public.gp_reviews;raise exception 'private read';exception when insufficient_privilege then null;end;
reset role;
set local role authenticated;
insert into public.gp_reports(review_id,reason) values(rid,'Test only');
perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text,true);
if exists(select from public.gp_reports) then raise exception 'report leak';end if;
update public.gp_reviews set story='Edited experience' where id=rid;
if exists(select from public.gp_public_reviews where id=rid) or not exists(select from public.gp_reviews where id=rid and status='pending') then raise exception 'failed re-review';end if;
delete from public.gp_reviews where id=rid;
reset role;
end $$;
select 'all checks passed' as smoke_test;
rollback;