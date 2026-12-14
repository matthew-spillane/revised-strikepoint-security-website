-- Run once in a dedicated Supabase project as the database owner.
begin;
create schema if not exists strikepoint_private;
revoke all on schema strikepoint_private from public, anon, authenticated;
create table strikepoint_private.editors (
 user_id uuid primary key references auth.users(id) on delete cascade,
 added_at timestamptz not null default now()
);
alter table strikepoint_private.editors enable row level security;
create table strikepoint_private.counters (yr integer primary key, n integer not null);
alter table strikepoint_private.counters enable row level security;

create function public.sp_is_editor() returns boolean
language sql stable security definer set search_path='' as $$
 select exists (select 1 from strikepoint_private.editors where user_id=(select auth.uid()));
$$;
revoke all on function public.sp_is_editor() from public,anon;
grant execute on function public.sp_is_editor() to authenticated;

create table public.sp_reports (
 id uuid primary key,
 code text not null unique,
 doc jsonb not null check (jsonb_typeof(doc)='object' and octet_length(doc::text)<1500000),
 version integer not null default 1 check (version > 0),
 live_version integer,
 archived boolean not null default false,
 saved_at timestamptz not null default now(),
 saved_by uuid not null,
 first_published_at timestamptz,
 check (not archived or live_version is null)
);
create table public.sp_publications (
 id uuid primary key references public.sp_reports(id) on delete cascade,
 code text not null unique,
 doc jsonb not null check ((doc->>'tlp') is not distinct from 'TLP:CLEAR'),
 published_at timestamptz not null,
 revised_at timestamptz not null
);
create index sp_latest on public.sp_publications(published_at desc);
create table public.sp_history (
 report_id uuid references public.sp_reports(id) on delete cascade,
 version integer not null,
 action text not null,
 editor uuid not null,
 changed_at timestamptz not null default now(),
 doc jsonb not null,
 primary key (report_id,version)
);
alter table public.sp_reports enable row level security;
alter table public.sp_history enable row level security;
alter table public.sp_publications enable row level security;
revoke all on public.sp_reports,public.sp_history,public.sp_publications from public,anon,authenticated;
grant select on public.sp_reports,public.sp_history to authenticated;
grant select on public.sp_publications to anon,authenticated;
create policy sp_editors_read on public.sp_reports for select to authenticated using ((select public.sp_is_editor()));
create policy sp_editors_history on public.sp_history for select to authenticated using ((select public.sp_is_editor()));
create policy sp_published on public.sp_publications for select to anon,authenticated using (true);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sp-research','sp-research',false,3145728,array['image/png','image/jpeg','image/webp','text/plain','text/csv','application/json']);
create policy sp_upload on storage.objects for insert to authenticated
 with check(bucket_id='sp-research' and (select public.sp_is_editor()) and
 name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp|txt|csv|json)$');
create policy sp_read_upload on storage.objects for select to authenticated
 using(bucket_id='sp-research' and (select public.sp_is_editor()));
-- The visible snapshot, not the working copy, controls public file access.
create policy sp_public_asset on storage.objects for select to anon,authenticated
 using(bucket_id='sp-research' and exists (
 select 1 from public.sp_publications p where p.id::text=split_part(storage.objects.name,'/',1)
 and (p.doc->'files') @> jsonb_build_array(jsonb_build_object('key',storage.objects.name))));

-- This is the only write path for the editorial and live tables.
create function public.sp_commit(p_id uuid,p_version integer,p_action text,p_doc jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.sp_reports%rowtype;
 y int := extract(year from now() at time zone 'UTC');
 seq int;
 f jsonb;
begin
 if not public.sp_is_editor() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_action is null or p_action not in ('save','publish','unpublish','archive','restore')
    or p_version is null or p_id is null or p_doc is null or jsonb_typeof(p_doc)<>'object'
    or jsonb_typeof(p_doc->'files') is distinct from 'array' then raise exception 'Invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into r from public.sp_reports where id=p_id for update;
 if coalesce(r.version,0)<>p_version then raise exception 'Stale version' using errcode='PT409'; end if;
 if (p_version=0 and p_action not in ('save','publish'))
    or (p_action='unpublish' and r.live_version is null)
    or (p_action='restore' and not coalesce(r.archived,false))
    or (r.archived and p_action<>'restore') then
    raise exception 'State changed' using errcode='PT409';
 end if;
 if p_action='publish' and ((p_doc->>'tlp') is distinct from 'TLP:CLEAR'
    or coalesce(btrim(p_doc->>'title'),'')='' or coalesce(btrim(p_doc->>'body'),'')=''
    or coalesce(btrim(p_doc->>'summary'),'')='') then raise exception 'Incomplete publication'; end if;
 for f in select value from jsonb_array_elements(p_doc->'files') loop
   if split_part(f->>'key','/',1) is distinct from p_id::text or not exists(
    select 1 from storage.objects where bucket_id='sp-research' and name=f->>'key'
   ) then raise exception 'Attachment is missing' using errcode='PT422'; end if;
 end loop;
 if p_version=0 then
   insert into strikepoint_private.counters as c (yr,n) values(y,1)
    on conflict(yr) do update set n=c.n+1 returning n into seq;
   r.code:='SP-'||y||'-'||lpad(seq::text,greatest(3,length(seq::text)),'0');
   insert into public.sp_reports(id,code,doc,saved_by) values(p_id,r.code,p_doc,auth.uid());
 else
   update public.sp_reports set doc=p_doc, version=version+1,saved_at=now(),saved_by=auth.uid() where id=p_id;
 end if;
 if p_action='publish' then
   update public.sp_reports set live_version=version, first_published_at=coalesce(first_published_at,now()) where id=p_id;
   insert into public.sp_publications(id,code,doc,published_at,revised_at)
    values(p_id,r.code,p_doc,coalesce(r.first_published_at,now()),now())
    on conflict(id) do update set doc=excluded.doc,revised_at=now();
 elsif p_action in ('unpublish','archive','restore') then
   delete from public.sp_publications where id=p_id;
   update public.sp_reports set live_version=null,archived=(p_action='archive') where id=p_id;
 end if;
 insert into public.sp_history(report_id,version,action,editor,doc) values(p_id,p_version+1,p_action,auth.uid(),p_doc);
 select * into r from public.sp_reports where id=p_id;
 return to_jsonb(r)-'saved_by';
end; $$;
revoke all on function public.sp_commit(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.sp_commit(uuid,integer,text,jsonb) to authenticated;
commit;
