-- QA DATA PREPARATION ONLY. Run once as postgres in the CURRENT app Supabase.
-- Requires specific approval of the effects below before execution.
-- Inserts 5 fictional businesses, 4 new profiles, 11 memberships, 2 subscription
-- accounts and 2 test plans. Creates NO Auth users/passwords, payments or orders.
-- Temporarily delegates ONLY work_tracking_subscription to postgres inside this
-- transaction for private data inserts, then revokes it and verifies restoration.
-- No API grants, RLS/policy/function/schema changes or existing-row updates.
-- Any failed check rolls back all inserts AND the temporary delegation.
-- Never rerun installers, change role grants manually, or delete rows to retry.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';

do $qa_seed$
declare
 labels constant text[]:=array['existing_owner','existing_operator','new_worker_1','new_worker_2','new_worker_3','new_worker_4','new_candidate'];
 emails constant text[]:=array['propietario.prueba@example.com','operador.prueba@example.com',
  'limites.01.20261015@example.invalid','limites.02.20261015@example.invalid',
  'limites.03.20261015@example.invalid','limites.04.20261015@example.invalid',
  'limites.05.20261015@example.invalid'];
 v_businesses constant uuid[]:=array[
  'eabe1015-2026-4000-8000-000000000001','eabe1015-2026-4000-8000-000000000002',
  'eabe1015-2026-4000-8000-000000000003','eabe1015-2026-4000-8000-000000000004',
  'eabe1015-2026-4000-8000-000000000005']::uuid[];
 accounts constant uuid[]:=array['eabe1015-2026-4000-8000-000000000091','eabe1015-2026-4000-8000-000000000092']::uuid[];
 protected_business constant uuid:='417f1d6e-d1da-4a78-9a6e-10420c5ee383';
 users uuid[]:=array[]::uuid[];
 person uuid;matches integer;valid boolean;i integer;
 original_sub text:=current_setting('request.jwt.claim.sub',true);
 before_members jsonb;before_profiles jsonb;before_business jsonb;before_roles jsonb;after_roles jsonb;
begin
 if current_user<>'postgres' then raise exception 'Run QA preparation as postgres in the app project';end if;
 if to_regprocedure('public.read_subscription_locations(jsonb)') is null
  or to_regprocedure('public.read_location_lifecycle(jsonb)') is null
  or to_regprocedure('public.accept_worker_invite(jsonb)') is null
  or not exists(select 1 from pg_attribute where attrelid='private.subscription_locations'::regclass and attname='lifecycle_version' and not attisdropped)
 then raise exception 'QA schema prerequisites missing; do not reinstall automatically';end if;
 if pg_has_role('postgres','work_tracking_subscription','SET') then
  raise exception 'Unexpected existing subscription delegation; no existing grant will be changed';end if;
 if not exists(select 1 from public.businesses where id=protected_business and name='Taller de prueba') then
  raise exception 'Expected existing QA business missing; check project before preparation';end if;
 if exists(select 1 from public.businesses where id=any(v_businesses)) then
  raise exception 'QA business IDs already exist; do not rerun, overwrite or delete to reinstall';end if;
 for i in 1..array_length(emails,1) loop
  select count(*)::integer,min(id::text)::uuid,
   coalesce(bool_and(email_confirmed_at is not null and deleted_at is null
    and (banned_until is null or banned_until<=now()) and is_anonymous is false),false)
  into matches,person,valid from auth.users where lower(email)=emails[i];
  if matches<>1 or not valid then raise exception 'Confirmed usable Auth identity required: %',labels[i];end if;
  users:=array_append(users,person);
  if i<=2 then
   if not exists(select 1 from public.profiles where id=person)
    or not exists(select 1 from public.business_members where business_id=protected_business and user_id=person and is_active and role=case when i=1 then 'owner' else 'operator' end)
   then raise exception 'Existing QA identity/role differs: %',labels[i];end if;
  elsif exists(select 1 from public.profiles where id=person)
   or exists(select 1 from public.business_members where user_id=person) then
   raise exception 'New QA identity already has application records: %; reconcile, do not overwrite',labels[i];
  end if;
 end loop;
 if (select count(distinct x) from unnest(users) x)<>7 then raise exception 'Seven distinct QA identities required';end if;

 -- Preserve existing QA profiles/memberships exactly, including inactive history.
 select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]') into before_members
  from public.business_members m where user_id=any(users[1:2]);
 select jsonb_agg(to_jsonb(p) order by p.id) into before_profiles from public.profiles p where id=any(users[1:2]);
 select to_jsonb(b) into before_business from public.businesses b where id=protected_business;
 select coalesce(jsonb_agg(to_jsonb(m) order by roleid,member,grantor),'[]') into before_roles
  from pg_auth_members m where roleid='work_tracking_subscription'::regrole or member='postgres'::regrole;

 -- Public fixture rows only; no existing profile/business/member is updated.
 for i in 3..6 loop
  insert into public.profiles(id,name,username) values(users[i],'Trabajador de límites '||(i-2)::text,null);
 end loop;
 insert into public.businesses(id,name,timezone,repair_sector) values
  (v_businesses[1],'Prueba de cupos 1','America/Mazatlan','mobile'),
  (v_businesses[2],'Prueba de cupos 2','America/Mazatlan','computer'),
  (v_businesses[3],'Prueba de cupos 3','America/Mazatlan','drone'),
  (v_businesses[4],'Prueba de vigencia','America/Mazatlan','automotive'),
  (v_businesses[5],'Prueba de vinculación','America/Mazatlan','mobile');
 for i in 1..3 loop
  insert into public.business_members(business_id,user_id,role) values(v_businesses[i],users[1],'owner');
 end loop;
 insert into public.business_members(business_id,user_id,role) values
  (v_businesses[1],users[2],'operator'),(v_businesses[5],users[1],'owner');
 for i in 3..6 loop
  insert into public.business_members(business_id,user_id,role) values(v_businesses[1],users[i],'operator');
 end loop;
 -- Historical fixture precondition: memberships predate the expired plan end.
 insert into public.business_members(business_id,user_id,role,created_at,updated_at) values
  (v_businesses[4],users[2],'owner',now()-interval '60 days',now()-interval '60 days'),
  (v_businesses[4],users[1],'operator',now()-interval '60 days',now()-interval '60 days');

 -- Same bounded installer delegation pattern as SQL33/34/35, restored before commit.
 grant work_tracking_subscription to postgres;
 set local role work_tracking_subscription;
 if exists(select 1 from private.subscription_accounts where id=any(accounts)) then
  raise exception 'QA subscription IDs already exist; no records will be overwritten';end if;
 perform set_config('request.jwt.claim.sub',users[1]::text,true);
 insert into private.subscription_accounts(id,owner_id) values(accounts[1],users[1]);
 insert into private.business_subscriptions(account_id,plan_code,terms_version,version,period_start,period_end,source,max_locations,max_workers_per_location)
 values(accounts[1],'business',1,1,now()-interval '1 day',now()+interval '30 days','simulation',3,5);
 for i in 1..3 loop
  insert into private.subscription_locations(business_id,account_id) values(v_businesses[i],accounts[1]);
 end loop;
 perform set_config('request.jwt.claim.sub',users[2]::text,true);
 insert into private.subscription_accounts(id,owner_id,created_at) values(accounts[2],users[2],now()-interval '60 days');
 insert into private.business_subscriptions(account_id,plan_code,terms_version,version,period_start,period_end,source,max_locations,max_workers_per_location)
 values(accounts[2],'business',1,1,now()-interval '60 days',now()-interval '30 days','simulation',3,5);
 insert into private.subscription_locations(business_id,account_id) values(v_businesses[4],accounts[2]);
 if (select count(*) from private.subscription_locations where account_id=accounts[1] and closed_at is null)<>3
  or (select count(*) from private.subscription_locations where account_id=accounts[2] and closed_at is null)<>1
  or exists(select 1 from private.subscription_orders where account_id=any(accounts)) then
  raise exception 'Unexpected QA locations or checkout orders; preparation rolled back';end if;
 set local role postgres;
 perform set_config('request.jwt.claim.sub',coalesce(original_sub,''),true);
 revoke work_tracking_subscription from postgres;

 select coalesce(jsonb_agg(to_jsonb(m) order by roleid,member,grantor),'[]') into after_roles
  from pg_auth_members m where roleid='work_tracking_subscription'::regrole or member='postgres'::regrole;
 if before_roles is distinct from after_roles or pg_has_role('postgres','work_tracking_subscription','SET') then
  raise exception 'Installer delegation not restored; preparation rolled back';end if;
 if before_members is distinct from (select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]') from public.business_members m where user_id=any(users[1:2]) and not(business_id=any(v_businesses)))
  or before_profiles is distinct from (select jsonb_agg(to_jsonb(p) order by p.id) from public.profiles p where id=any(users[1:2]))
  or before_business is distinct from (select to_jsonb(b) from public.businesses b where id=protected_business) then
  raise exception 'Existing QA rows changed; preparation rolled back';end if;
 if (select count(*) from public.business_members where business_id=any(v_businesses))<>11
  or (select count(*) from public.business_members where business_id=v_businesses[1] and role='operator' and is_active)<>5
  or exists(select 1 from public.profiles where id=users[7])
  or exists(select 1 from public.business_members where user_id=users[7]) then
  raise exception 'Unexpected fixture access count or candidate membership; preparation rolled back';end if;
end;
$qa_seed$;
commit;
select true as qa_fixture_ready,5 as fictional_businesses,4 as new_profiles,11 as new_memberships,
 2 as test_plans,false as auth_changed,false as existing_rows_changed,
 false as payments_created,false as permissions_left_changed;
