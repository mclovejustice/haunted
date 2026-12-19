create schema gp_internal;
revoke all on schema gp_internal from public,anon,authenticated;
create table public.gp_venues(site text check(site in ('uk','us')),venue_id integer check(venue_id>0),primary key(site,venue_id));
insert into public.gp_venues select 'uk',unnest(array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,82,83,84,85,86,87,88,90,91,92,93,94,95,96,97,98,99,100,101,102,103,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,127,128,129,130,131,133,142,143,144,146,147,150,151,152,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,229,230,231,232,233,234,235,236,237,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,278,279,280,281,282,283,284,285,286,287,288,290,293,294,299,300,301,302,304,305,306,312,313,314,315,316,317,320,321,322,323,324,325,326,328,329,330,331,332,333,334,335,336,337,338,339,340,341,342,343,344,345,346,347,351,354,355,356,357,358,359,360,361,362,363,364,366,367,368,369,370,371,372,373,374,375,376,377,378,379,380,381,382,383,384,385,386,387,388,389,390,391,392,393,394,395,396,397,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,427,428,429,430,432,433,435,436,437,438,439,440,441,442,444,445,446,447,450,451,452,453,454,455,456,457,458,459,462,463,464,465,466,467,468,469,470,471,475,476,477,478,479,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,495,496,497,498,499,500,501,502,503,504,505,506,507,508,509,510,511,512,513,514,516,517,518,519,520,521,522,523,524,525,526,527,528,530,531,532,533,534,535,536,537,538,539,540,546,547,548,550,553,555,556,557,558,562,563,565,566,568,569,571,573,574,575,576,577,578,579,581,582,585]) union all select 'us',unnest(array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,188,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,363,364,365,366,367,368,369,370,371,372,373,374,375,376,377,378,379,380,381,382,383,385,386,387,389,390,391,392,393,394,395,396,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,426,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,442,443,444,445,446,447,448,449,450,451,452,453,454,455,456,457,458,459,460,461,462,463,464,465,466,467,468,469,470,471,472,473,474,475,476,477,478,479,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,495,496,497,498,499,500,501,502,503,504,505,506,507,508,509,510,511,512,513,514,515,516,517,518,519,520,521,522,523,524,525,526,527,528,529,530,531,532,533,534,535,536,537,538,539,540,541,542,543,544,545,546,547,548,549,550,551,552,553,554,555,556,557,558,559,560,561,562,563,564,565,566,567,568,569,570,571,572,573,574]);
create table public.gp_places(
 user_id uuid default auth.uid() references auth.users(id) on delete cascade,
 site text, venue_id integer, favourite boolean not null default true, visited boolean not null default false,
 planned_for date, notes text not null default '' check(length(notes)<=20000),
 updated_at timestamptz not null default now(), primary key(user_id,site,venue_id),
 foreign key(site,venue_id) references public.gp_venues);
create index gp_places_venue on public.gp_places(site,venue_id);
create table public.gp_journals(user_id uuid default auth.uid() references auth.users(id) on delete cascade,
 site text check(site in ('uk','us')), notes text not null default '' check(length(notes)<=200000),
 updated_at timestamptz not null default now(),primary key(user_id,site));
create table public.gp_trips(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 site text not null check(site in ('uk','us')), title text not null check(length(trim(title)) between 1 and 120),
 venue_ids integer[] not null check(cardinality(venue_ids) between 1 and 100 and array_ndims(venue_ids)=1),
 planned_for date, notes text not null default '' check(length(notes)<=20000),updated_at timestamptz not null default now());
create index gp_trips_owner on public.gp_trips(user_id,site,updated_at desc);
create table public.gp_reviews(
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 site text not null, venue_id integer not null,foreign key(site,venue_id) references public.gp_venues,
 unique(user_id,site,venue_id), alias text not null default 'Anonymous' check(length(trim(alias)) between 1 and 40),
 visit_confirmed boolean not null check(visit_confirmed),rating smallint not null check(rating between 1 and 5),
 experience text not null check(experience in ('none','unsure','unexplained')),
 story text not null check(length(trim(story)) between 10 and 3000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 updated_at timestamptz not null default now());
create index gp_reviews_location on public.gp_reviews(site,venue_id);
create index gp_moderation on public.gp_reviews(status,updated_at);
create table public.gp_public_reviews(
 id uuid primary key references public.gp_reviews(id) on delete cascade,site text not null,venue_id integer not null,
 alias text not null,rating smallint not null,experience text not null,story text not null,published_at timestamptz not null default now());
create index gp_feed on public.gp_public_reviews(site,venue_id,published_at desc);
create table public.gp_reports(
 user_id uuid default auth.uid() references auth.users(id) on delete cascade,
 review_id uuid references public.gp_public_reviews(id) on delete cascade,
 reason text not null check(length(trim(reason)) between 3 and 500),created_at timestamptz not null default now(),primary key(user_id,review_id));
create index gp_reports_review on public.gp_reports(review_id);
alter table public.gp_venues enable row level security;
revoke all on public.gp_venues from public,anon,authenticated;
grant select on public.gp_venues to anon,authenticated;
create policy read_only on public.gp_venues for select to anon,authenticated using(true);
alter table public.gp_places enable row level security;
revoke all on public.gp_places from public,anon,authenticated;
create policy owner_only on public.gp_places for all to authenticated using ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false') with check ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,insert,delete on public.gp_places to authenticated;
alter table public.gp_journals enable row level security;
revoke all on public.gp_journals from public,anon,authenticated;
create policy owner_only on public.gp_journals for all to authenticated using ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false') with check ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,insert,delete on public.gp_journals to authenticated;
alter table public.gp_trips enable row level security;
revoke all on public.gp_trips from public,anon,authenticated;
create policy owner_only on public.gp_trips for all to authenticated using ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false') with check ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,insert,delete on public.gp_trips to authenticated;
alter table public.gp_reviews enable row level security;
revoke all on public.gp_reviews from public,anon,authenticated;
create policy owner_only on public.gp_reviews for all to authenticated using ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false') with check ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,delete,insert(site,venue_id,alias,visit_confirmed,rating,experience,story) on public.gp_reviews to authenticated;
alter table public.gp_public_reviews enable row level security;
revoke all on public.gp_public_reviews from public,anon,authenticated;
grant select on public.gp_public_reviews to anon,authenticated;
create policy read_only on public.gp_public_reviews for select to anon,authenticated using(true);
alter table public.gp_reports enable row level security;
revoke all on public.gp_reports from public,anon,authenticated;
create policy owner_only on public.gp_reports for all to authenticated using ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false') with check ((select auth.uid())=user_id and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false');
grant select,insert(review_id,reason) on public.gp_reports to authenticated;
grant update(favourite,visited,planned_for,notes) on public.gp_places to authenticated;
grant update(notes) on public.gp_journals to authenticated;
grant update(title,venue_ids,planned_for,notes) on public.gp_trips to authenticated;
grant update(alias,rating,experience,story,visit_confirmed) on public.gp_reviews to authenticated;
create function gp_internal.before_save() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at:=clock_timestamp();
 if tg_table_name='gp_trips' then
 if exists(select from unnest(new.venue_ids) as u(v) where not exists(select from public.gp_venues g where g.site=new.site and g.venue_id=u.v)) then raise exception 'Unknown stop'; end if;
 elsif tg_table_name='gp_reviews' then
 if tg_op='INSERT' or current_user in ('authenticated','anon','authenticator') then new.status:='pending'; end if;
 end if;
 return new;
end $$;
create trigger gp_save before insert or update on public.gp_places for each row execute function gp_internal.before_save();
create trigger gp_save before insert or update on public.gp_journals for each row execute function gp_internal.before_save();
create trigger gp_save before insert or update on public.gp_trips for each row execute function gp_internal.before_save();
create trigger gp_save before insert or update on public.gp_reviews for each row execute function gp_internal.before_save();
create function gp_internal.publish_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='approved' then
 insert into public.gp_public_reviews(id,site,venue_id,alias,rating,experience,story) values(new.id,new.site,new.venue_id,new.alias,new.rating,new.experience,new.story)
 on conflict(id) do update set alias=excluded.alias,rating=excluded.rating,experience=excluded.experience,story=excluded.story,published_at=now();
 elsif old.status='approved' then delete from public.gp_public_reviews where id=new.id;
 end if;
 return new;
end $$;
create trigger gp_publish after update on public.gp_reviews for each row execute function gp_internal.publish_review();
revoke all on all functions in schema gp_internal from public,anon,authenticated;