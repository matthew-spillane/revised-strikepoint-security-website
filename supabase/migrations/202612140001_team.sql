-- Apply once after 202612130001. Existing editors retain their administrative rights.
begin;
create table strikepoint_private.members(
 slug text primary key check(slug ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
 name text not null check(length(btrim(name)) between 1 and 80),
 level text not null check(level in ('administrator','researcher','contributor','disabled')),
 user_id uuid unique references auth.users on delete set null,
 media uuid unique not null default gen_random_uuid(),
 invite text unique,
 expires timestamptz,
 profile jsonb not null default '{}',
 constraint profile_limits check(jsonb_typeof(profile)='object' and octet_length(profile::text)<12000)
);
alter table strikepoint_private.members enable row level security;
insert into strikepoint_private.members(slug,name,level,user_id)
 select 'editor-'||user_id::text,'Strikepoint Labs','administrator',user_id from strikepoint_private.editors;
create table strikepoint_private.settings (
 singleton boolean primary key default true check(singleton), details jsonb not null default '{}'
);
alter table strikepoint_private.settings enable row level security;
insert into strikepoint_private.settings default values;
alter table public.sp_reports add column owner_slug text references strikepoint_private.members(slug) on update cascade,
 add column source_info jsonb, add column review boolean not null default false;
update public.sp_reports r set owner_slug=m.slug from strikepoint_private.members m where m.user_id=r.saved_by;
create or replace function public.sp_is_editor() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from strikepoint_private.members where user_id=auth.uid() and level<>'disabled');
$$;
create function public.sp_claim() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from strikepoint_private.members where user_id=auth.uid()) then
  update strikepoint_private.members m set user_id=auth.uid(),invite=null,expires=null
    from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=m.invite
    and m.user_id is null and m.expires>now() and m.level<>'disabled';
 end if;
 return public.sp_is_editor();
end; $$;
create function public.sp_directory() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('people',coalesce((select jsonb_agg(jsonb_build_object(
  'slug',slug,'name',name,'profile',profile) order by name)
  from strikepoint_private.members where level<>'disabled' and (user_id is not null or profile->>'listed'='true')),'[]'),
  'contact',details->>'contact','intro',details->>'intro') from strikepoint_private.settings;
$$;
create function public.sp_workspace() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('me',jsonb_build_object('slug',a.slug,'name',a.name,'level',a.level,'profile',a.profile,'media',a.media),
  'settings',s.details,
  'people',coalesce((select jsonb_agg(jsonb_build_object('slug',m.slug,'name',m.name,'profile',m.profile,
   'level',m.level,'pending',m.user_id is null,'expires',m.expires) order by m.name)
   from strikepoint_private.members m where a.level='administrator' or m.level<>'disabled'),'[]'))
 from strikepoint_private.members a cross join strikepoint_private.settings s
 where a.user_id=auth.uid() and a.level<>'disabled';
$$;
create function public.sp_manage(op text, data jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare
 me strikepoint_private.members%rowtype;
 p jsonb:=data->'profile';
 av text:=p->>'avatar';
 target text:=data->>'slug';
 email_in text:=lower(btrim(data->>'email'));
begin
 select * into me from strikepoint_private.members where user_id=auth.uid() and level<>'disabled' for update;
 if not found or jsonb_typeof(data) is distinct from 'object' or octet_length(data::text)>15000 then
  raise insufficient_privilege; end if;
 if op='profile' then
  if coalesce(av,'')<>'' and (split_part(av,'/',1)<>me.media::text or av !~ '\.(png|jpg|webp)$'
    or not exists(select from storage.objects where bucket_id='sp-research' and name=av)) then
   raise exception 'Invalid image' using errcode='PT422'; end if;
  update strikepoint_private.members set name=btrim(data->>'name'),profile=p where slug=me.slug;
 elsif me.level<>'administrator' then raise insufficient_privilege;
 elsif op='settings' then
  update strikepoint_private.settings set details=data;
 elsif op='invite' and data->>'level' in ('administrator','researcher','contributor')
      and length(email_in) between 5 and 254 and email_in like '%@%.%' then
  if exists(select from auth.users u join strikepoint_private.members m on m.user_id=u.id where lower(u.email)=email_in)
    or exists(select from strikepoint_private.members where slug=target or invite=email_in) then
    raise exception 'Member exists' using errcode='PT409'; end if;
  insert into strikepoint_private.members(slug,name,level,invite,expires,profile)
   values(target,btrim(data->>'name'),data->>'level',email_in,now()+interval '7 days',jsonb_build_object('listed',data->'listed'='true'));
 elsif op='role' and target<>me.slug then
  update strikepoint_private.members set level=data->>'level',setup_hash=null where slug=target;
  if not found then raise insufficient_privilege; end if;
 elsif op='cancel' then
  delete from strikepoint_private.members where slug=target and user_id is null and invite is not null
   and not exists(select from public.sp_reports r where r.doc->'coauthors' ? target);
  if not found then raise insufficient_privilege; end if;
 else raise insufficient_privilege;
 end if;
 return true;
end; $$;
create function public.sp_can_edit(rid text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from strikepoint_private.members m where m.user_id=auth.uid() and m.level<>'disabled' and
  (m.level='administrator' or exists(select from public.sp_reports r where r.id::text=rid and
   (r.owner_slug=m.slug or r.doc->'coauthors' ? m.slug))));
$$;
drop policy sp_editors_read on public.sp_reports;
drop policy sp_editors_history on public.sp_history;
create policy sp_editors_read on public.sp_reports for select to authenticated using(public.sp_can_edit(id::text));
create policy sp_editors_history on public.sp_history for select to authenticated using(public.sp_can_edit(report_id::text));
create function public.sp_media_access(folder text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from strikepoint_private.members where user_id=auth.uid() and level<>'disabled' and
 (media::text=folder or (not exists(select from strikepoint_private.members where media::text=folder)
 and (not exists(select from public.sp_reports where id::text=folder) or public.sp_can_edit(folder)))));
$$;
drop policy sp_read_upload on storage.objects;
drop policy sp_upload on storage.objects;
create policy sp_upload on storage.objects for insert to authenticated with check(
 bucket_id='sp-research' and public.sp_media_access(split_part(name,'/',1))
 and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp|txt|csv|json)$');
create policy sp_read_upload on storage.objects for select to authenticated using(bucket_id='sp-research'
 and (public.sp_can_edit(split_part(name,'/',1)) or (public.sp_is_editor() and owner_id=auth.uid()::text)));
create policy sp_avatar on storage.objects for select to anon,authenticated using(bucket_id='sp-research' and
 exists(select from jsonb_array_elements(public.sp_directory()->'people') p where p->'profile'->>'avatar'=name));

alter function public.sp_commit(uuid,integer,text,jsonb) set schema strikepoint_private;
revoke all on function strikepoint_private.sp_commit(uuid,integer,text,jsonb) from public,anon,authenticated;
create function public.sp_commit(p_id uuid,p_version integer,p_action text,p_doc jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me strikepoint_private.members%rowtype;
 oldrow public.sp_reports%rowtype;
 author_slug text;
 others jsonb:=coalesce(p_doc->'coauthors','[]');
 writers jsonb;
 credit text;
 source_data jsonb:=p_doc->'sourceInfo';
 result jsonb;
begin
 select * into me from strikepoint_private.members where user_id=auth.uid() and level<>'disabled' for share;
 if not found then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into oldrow from public.sp_reports where id=p_id for update;
 if found and not public.sp_can_edit(p_id::text) then raise insufficient_privilege; end if;
 author_slug:=coalesce(oldrow.owner_slug,me.slug);
 if me.level<>'administrator' and (me.level='contributor' or author_slug<>me.slug) and p_action<>'save' then
  raise insufficient_privilege; end if;
 if me.level<>'administrator' and author_slug<>me.slug and others<>coalesce(oldrow.doc->'coauthors','[]') then
  raise insufficient_privilege; end if;
 if me.level<>'administrator' then
  p_doc:=p_doc||jsonb_build_object('featured',coalesce(oldrow.doc->'featured','false'));
 end if;
 if jsonb_typeof(others)<>'array' or jsonb_array_length(others)>10 or others ? author_slug
   or octet_length(source_data::text)>3000
   or exists(select from strikepoint_private.members where media=p_id) then raise insufficient_privilege;end if;
 select jsonb_agg(jsonb_build_object('slug',slug,'name',name) order by (slug=author_slug) desc,name),
 string_agg(name,', ' order by (slug=author_slug) desc,name) into writers,credit
 from strikepoint_private.members where slug=author_slug or
  (others ? slug and ((level<>'disabled' and user_id is not null) or oldrow.doc->'coauthors' ? slug));
 if jsonb_array_length(writers)<>jsonb_array_length(others)+1 then raise insufficient_privilege;end if;
 perform strikepoint_private.sp_commit(p_id,p_version,p_action,
  (p_doc-'sourceInfo'-'review')||jsonb_build_object('author',credit,'authors',writers,'coauthors',others));
 update public.sp_reports r set owner_slug=author_slug,source_info=source_data,
  review=(p_action='save' and coalesce(p_doc->>'review','')='true') where id=p_id
  returning to_jsonb(r)-'saved_by' into result;
 return result;
end; $$;
revoke all on function public.sp_directory() from public;
grant execute on function public.sp_directory() to anon,authenticated;
revoke all on function public.sp_commit(uuid,integer,text,jsonb),public.sp_can_edit(text),public.sp_media_access(text),
 public.sp_claim(),public.sp_workspace(),public.sp_manage(text,jsonb) from public,anon;
grant execute on function public.sp_commit(uuid,integer,text,jsonb),public.sp_can_edit(text),public.sp_media_access(text),
 public.sp_claim(),public.sp_workspace(),public.sp_manage(text,jsonb) to authenticated;
-- Server can create a login only after consuming an administrator-issued link.
alter table strikepoint_private.members add column setup_hash bytea unique;
create function public.sp_setup_link(target text) returns text language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if not exists(select from strikepoint_private.members where user_id=auth.uid() and level='administrator') then
  raise insufficient_privilege; end if;
 update strikepoint_private.members set setup_hash=sha256(convert_to(token,'UTF8')),expires=now()+interval '48 hours'
 where slug=target and user_id is null and level<>'disabled' and invite is not null;
 if not found then raise insufficient_privilege; end if;
 return token;
end; $$;
create function public.sp_take_invite(code text, address text) returns text language plpgsql security definer set search_path='' as $$
declare login_email text;
begin
 update strikepoint_private.members set setup_hash=null
 where setup_hash=sha256(convert_to(code,'UTF8')) and invite=lower(btrim(address))
 and expires>now() and level<>'disabled' and user_id is null returning invite into login_email;
 return login_email;
end; $$;
revoke all on function public.sp_setup_link(text),public.sp_take_invite(text,text) from public,anon,authenticated;
grant execute on function public.sp_setup_link(text) to authenticated;
grant execute on function public.sp_take_invite(text,text) to service_role;
notify pgrst, 'reload schema';
commit;
