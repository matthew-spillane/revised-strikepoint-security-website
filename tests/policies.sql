-- Disposable plain PostgreSQL CI database only. Emulates Supabase role and
-- table names to exercise the real migration. Never run on a hosted project.
\set ON_ERROR_STOP on
begin;
create role service_role nologin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid;
$$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant select,insert on storage.objects to anon,authenticated;
commit;
\ir ../supabase/migrations/202612130001_strikepoint.sql
begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into strikepoint_private.editors(user_id) values ('11111111-1111-4111-8111-111111111111');
commit;
\ir ../supabase/migrations/202612140001_team.sql
begin;
update strikepoint_private.members set slug='owner',name='Test Owner';
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into storage.objects values ('sp-research','33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444.txt');
do $$
declare
 rid uuid:='33333333-3333-4333-8333-333333333333';
 d jsonb:='{"tlp":"TLP:CLEAR","title":"Test","summary":"Example","body":"First","files":[{"key":"33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444.txt"}]}';
begin
 perform public.sp_commit(rid,0,'save',d);
 if exists(select from public.sp_publications) then raise exception 'Draft is visible'; end if;
 perform public.sp_commit(rid,1,'publish',d);
 perform public.sp_commit(rid,2,'save',d||'{"body":"Private revision"}');
 if (select doc->>'body' from public.sp_publications) is distinct from 'First' then raise exception 'Snapshot mismatch'; end if;
 begin
  perform public.sp_commit(rid,1,'publish',d);
  raise exception 'Accepted stale version';
 exception when sqlstate 'PT409' then null; end;
 begin
  perform public.sp_commit(rid,3,'publish',d||'{"tlp":"TLP:RED"}');
  raise exception 'Accepted restricted publication';
 exception when raise_exception then
  if sqlerrm<>'Incomplete publication' then raise;end if;
 end;
end; $$;
set local role anon;
do $$begin
 if has_table_privilege(current_user,'public.sp_reports','SELECT') then raise exception 'Anonymous draft privilege'; end if;
 if (select count(*) from storage.objects)<>1 then raise exception 'File missing'; end if;
 if (select count(*) from public.sp_publications)<>1 then raise exception 'Live report missing'; end if;
end; $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$begin
 if exists(select from public.sp_reports) or exists(select from public.sp_history) then raise exception 'Outsider sees drafts'; end if;
 begin
  perform public.sp_commit('33333333-3333-4333-8333-333333333333',3,'archive','{}');
  raise exception 'Unauthorized write accepted';
 exception when insufficient_privilege then null;end;
end; $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare r public.sp_reports%rowtype;
begin
 select * into strict r from public.sp_reports;
 perform public.sp_commit(r.id,3,'unpublish',r.doc);
 perform public.sp_commit(r.id,4,'archive',r.doc);
 perform public.sp_commit(r.id,5,'restore',r.doc);
 if (select count(*) from public.sp_history)<>6 then raise exception 'Revision mismatch'; end if;
 if exists(select from public.sp_publications) then raise exception 'Live copy survived restore'; end if;
end; $$;
set local role anon;
do $$begin if exists(select from storage.objects) then raise exception 'File still visible';end if;end; $$;
reset role;
update auth.users set email='test@example.org',email_confirmed_at=now() where id='22222222-2222-4222-8222-222222222222';
set local role authenticated;
select public.sp_manage('invite','{"slug":"link-test","email":"link@example.org","level":"researcher","name":"Link Test"}');
select set_config('test.link',public.sp_setup_link('link-test'),true);
set local role service_role;
do $$begin
 if public.sp_take_invite(current_setting('test.link'),'link@example.org') is distinct from 'link@example.org' or
    public.sp_take_invite(current_setting('test.link'),'link@example.org') is not null then raise exception 'Bad code handling';end if;
end;$$;
set local role authenticated;
select public.sp_manage('invite','{"slug":"second","email":"test@example.org","level":"contributor","name":"Other"}');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.sp_claim();
do $$
declare
 d jsonb:='{"tlp":"TLP:CLEAR","author":"Spoof","title":"Test","summary":"Example","body":"First","files":[],"sourceInfo":{"private":true}}';
 rid uuid:='55555555-5555-4555-8555-555555555555';
begin
 if not public.sp_is_editor() or exists(select from public.sp_reports) then raise exception 'Access isolation failed'; end if;
 perform public.sp_commit(rid,0,'save',d);
 begin perform public.sp_manage('role','{"slug":"second","level":"administrator"}');raise exception 'Escalation';
 exception when insufficient_privilege then null; end;
 begin perform public.sp_commit(rid,1,'publish',d);raise exception 'Published by contributor';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 perform public.sp_commit(rid,1,'publish',d||'{"coauthors":["owner"]}');
 if not exists(select from public.sp_publications where id=rid and doc->>'author'='Other, Test Owner'
    and not doc ? 'sourceInfo') then raise exception 'Attribution or private source leak';end if;
 perform public.sp_manage('role','{"slug":"second","level":"researcher"}');
 perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
 perform public.sp_commit(rid,2,'publish',d);
 begin perform public.sp_commit('33333333-3333-4333-8333-333333333333',6,'save',d);raise exception 'Cross-author write';
 exception when insufficient_privilege then null; end;
end; $$;
rollback;



