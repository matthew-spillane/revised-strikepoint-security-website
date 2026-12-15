-- For a fresh install after both migrations and a confirmed Supabase Auth login.
-- Replace all three placeholder values. Use Team access for additional members.
insert into strikepoint_private.members(user_id,slug,name,level)
select id,'first-researcher','First Researcher','administrator'
from auth.users where id='REPLACE-WITH-USER-UUID'::uuid and email_confirmed_at is not null
on conflict do nothing;
