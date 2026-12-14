-- Run AFTER creating the editor under Authentication > Users.
-- Replace the example UUID with the confirmed user's actual UUID.
insert into strikepoint_private.editors(user_id)
values ('REPLACE-WITH-USER-UUID'::uuid) on conflict do nothing;

-- To revoke, substitute the same UUID and execute only this statement.
-- delete from strikepoint_private.editors where user_id='REPLACE-WITH-USER-UUID'::uuid;
