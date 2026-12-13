-- SQL34: explicit subscription locations and transactional worker capacity.
-- Install once after SQL26 and SQL33. No data is grouped automatically; no charge.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.subscription_checkout(jsonb)') is null or to_regprocedure('public.complete_owner_setup(jsonb)') is null then raise exception 'Run as postgres after SQL26 and SQL33';end if;
 if to_regclass('private.location_receipts') is not null or exists(select 1 from pg_roles where rolname='work_tracking_locations') then raise exception 'Locations already installed; never reinstall';end if;
end;$preflight$;
create role work_tracking_locations nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_locations,work_tracking_subscription to postgres;
grant usage,create on schema private,public to work_tracking_locations;
grant create on schema private to work_tracking_subscription;
grant execute on function private.request_actor_id(),private.team_email(),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.receive_text(jsonb,text,integer,boolean),private.is_known_timezone(text) to work_tracking_locations;
grant select on public.businesses,public.business_members to work_tracking_locations;
grant insert(name,timezone,repair_sector) on public.businesses to work_tracking_locations;
grant insert(business_id,user_id,role) on public.business_members to work_tracking_locations;
-- This role cannot log in or be assumed by API roles. Its public RPC checks source ownership.
create policy locations_business_read on public.businesses for select to work_tracking_locations using(true);
create policy locations_members_read on public.business_members for select to work_tracking_locations using(true);
create policy locations_business_insert on public.businesses for insert to work_tracking_locations with check(true);
create policy locations_owner_insert on public.business_members for insert to work_tracking_locations with check(role='owner' and user_id=private.request_actor_id());
set local role work_tracking_subscription;
grant select on private.subscription_accounts,private.subscription_locations,private.business_subscriptions to work_tracking_locations;
grant insert on private.subscription_locations to work_tracking_locations;
create policy locations_account_read on private.subscription_accounts for select to work_tracking_locations using(owner_id=private.request_actor_id());
create policy locations_link_read on private.subscription_locations for select to work_tracking_locations using(true);
create policy locations_plan_read on private.business_subscriptions for select to work_tracking_locations using(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id()));
create policy locations_link_insert on private.subscription_locations for insert to work_tracking_locations with check(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id()));
set local role postgres;
create table private.location_receipts(
 operation_key uuid primary key,actor_id uuid not null references auth.users(id),business_id uuid not null references public.businesses(id),
 account_id uuid not null references private.subscription_accounts(id),request jsonb not null,result jsonb not null,created_at timestamptz not null default now()
);
create index location_receipts_actor on private.location_receipts(actor_id);
create index location_receipts_business on private.location_receipts(business_id);
create index location_receipts_account on private.location_receipts(account_id);
alter table private.location_receipts owner to work_tracking_locations;
alter table private.location_receipts enable row level security;alter table private.location_receipts force row level security;
revoke all on private.location_receipts from public,anon,authenticated,service_role;
create policy location_receipt_read on private.location_receipts for select to work_tracking_locations using(actor_id=private.request_actor_id());
create policy location_receipt_insert on private.location_receipts for insert to work_tracking_locations with check(actor_id=private.request_actor_id());

create function public.read_subscription_locations(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $read$
declare actor uuid:=private.request_actor_id();biz uuid;acc uuid;s private.business_subscriptions;rows jsonb;candidates jsonb;used integer;begin
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 if actor is null or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 select account_id into acc from private.subscription_locations where business_id=biz;
 if acc is not null and not exists(select 1 from private.subscription_accounts where id=acc and owner_id=actor) then raise exception using message='ACCESS_DENIED';end if;
 select * into s from private.business_subscriptions where account_id=acc;
 select count(*) into used from private.subscription_locations where account_id=acc;
 if used>1000 then raise exception using message='LIMIT_REACHED';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'timezone',b.timezone,'sector',b.repair_sector,'workers',
 (select count(*) from public.business_members m where m.business_id=b.id and m.role='operator' and m.is_active),'accessible',exists(select 1 from public.business_members m where m.business_id=b.id and m.user_id=actor and m.role='owner' and m.is_active)) order by b.name,b.id),'[]') into rows
 from private.subscription_locations l join public.businesses b on b.id=l.business_id where l.account_id=acc;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'name',q.name,'timezone',q.timezone,'sector',q.repair_sector,'workers',q.workers) order by q.name,q.id),'[]') into candidates from (
 select b.*, (select count(*) from public.business_members m where m.business_id=b.id and m.role='operator' and m.is_active) workers
 from public.businesses b where b.id<>biz and exists(select 1 from public.business_members m where m.business_id=b.id and m.user_id=actor and m.role='owner' and m.is_active)
 and not exists(select 1 from private.subscription_locations l where l.business_id=b.id)
 and not exists(select 1 from public.business_members m where m.business_id=b.id and m.role='owner' and m.is_active and m.user_id<>actor)
 order by b.name,b.id limit 51) q;
 return jsonb_build_object('business_id',biz,'account_id',acc,'server_now',now(),'subscription',case when s.account_id is null then null else to_jsonb(s) end,'locations',rows,'candidates',candidates,'used_locations',used);
end;$read$;
alter function public.read_subscription_locations(jsonb) owner to work_tracking_locations;
revoke all on function public.read_subscription_locations(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_subscription_locations(jsonb) to authenticated;

create function public.write_subscription_location(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $write$
declare actor uuid:=private.request_actor_id();biz uuid;target uuid;acc uuid;op uuid;act text;n text;zone text;sector text;lock_id uuid;s private.business_subscriptions;old private.location_receipts;res jsonb;workers integer;begin
 act:=p_request->>'action';
 if act='create' then perform private.receive_object(p_request,array['business_id','operation_key','action','name','timezone','sector'],'request');
 elsif act='link' then perform private.receive_object(p_request,array['business_id','operation_key','action','target_business_id','confirm_same_company'],'request');
 else raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if actor is null or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if act='link' then target:=private.receive_uuid(p_request->'target_business_id','target_business_id');if target=biz or p_request->'confirm_same_company' is distinct from 'true'::jsonb then raise exception using message='VALIDATION_ERROR';end if;end if;
 -- Same order as checkout: location keys before account, then operation key.
 for lock_id in select distinct x from unnest(array[biz,target]) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended('subscription-location:'||lock_id::text,0));
 end loop;
 select account_id into acc from private.subscription_locations where business_id=biz;
 if acc is null then raise exception using message='SUBSCRIPTION_REQUIRED';end if;
 if not exists(select 1 from private.subscription_accounts where id=acc and owner_id=actor) then raise exception using message='ACCESS_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('subscription-account:'||acc::text,0));
 perform pg_advisory_xact_lock(hashtextextended('location-order:'||op::text,0));
 select * into old from private.location_receipts where operation_key=op;
 if found then
  if old.actor_id<>actor or old.business_id<>biz or old.account_id<>acc or old.request is distinct from p_request then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  if not exists(select 1 from public.business_members where business_id=(old.result->>'location_id')::uuid and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',old.result);
 end if;
 select * into s from private.business_subscriptions where account_id=acc;
 if s.account_id is null then raise exception using message='SUBSCRIPTION_REQUIRED';end if;
 if s.period_end<=clock_timestamp() then raise exception using message='SUBSCRIPTION_EXPIRED';end if;
 if (select count(*) from private.subscription_locations where account_id=acc)>=s.max_locations then raise exception using message='LOCATION_LIMIT_REACHED';end if;
 if act='create' then
  perform private.team_email();
  n:=private.receive_text(p_request->'name','name',200,true);zone:=private.receive_text(p_request->'timezone','timezone',100,true);sector:=private.receive_text(p_request->'sector','sector',60,true);
  if not private.is_known_timezone(zone) then raise exception using message='VALIDATION_ERROR',detail='timezone';end if;
  if sector not in ('automotive','motorcycle','heavy_vehicle','bicycle','electric_mobility','mobile','computer','console','drone','camera','audio_tv','printing','networking','home_appliance','refrigeration','air_conditioning','power_tools','small_engines','industrial_machinery','agricultural_equipment','water_pumps','sewing_equipment','musical_instruments','watches_jewelry','leather_goods','furniture','other_repair') then raise exception using message='VALIDATION_ERROR',detail='sector';end if;
  insert into public.businesses(name,timezone,repair_sector) values(n,zone,sector) returning id into target;
  insert into public.business_members(business_id,user_id,role) values(target,actor,'owner');
 else
  if not exists(select 1 from public.business_members where business_id=target and user_id=actor and role='owner' and is_active)
  or exists(select 1 from public.business_members where business_id=target and role='owner' and is_active and user_id<>actor) then raise exception using message='ACCESS_DENIED';end if;
  if exists(select 1 from private.subscription_locations where business_id=target) then raise exception using message='LOCATION_ALREADY_LINKED';end if;
  select count(*) into workers from public.business_members where business_id=target and role='operator' and is_active;
  if workers>s.max_workers_per_location then raise exception using message='WORKER_LIMIT_REACHED';end if;
 end if;
 insert into private.subscription_locations values(target,acc);
 res:=jsonb_build_object('business_id',biz,'location_id',target,'account_id',acc,'action',act,'operation_key',op);
 insert into private.location_receipts(operation_key,actor_id,business_id,account_id,request,result) values(op,actor,biz,acc,p_request,res);
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$write$;
alter function public.write_subscription_location(jsonb) owner to work_tracking_locations;
revoke all on function public.write_subscription_location(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.write_subscription_location(jsonb) to authenticated;

-- Applies to actual acceptance/reactivation, not invitation creation. No quota on old
-- unlinked businesses; existing active members and operational data are preserved.
create function private.enforce_worker_capacity() returns trigger language plpgsql security definer set search_path='' as $quota$
declare acc uuid;s private.business_subscriptions;n integer;begin
 if new.role<>'operator' or not new.is_active then return new;end if;
 if tg_op='UPDATE' then if old.role='operator' and old.is_active and old.business_id=new.business_id then return new;end if;end if;
 perform pg_advisory_xact_lock(hashtextextended('subscription-location:'||new.business_id::text,0));
 select account_id into acc from private.subscription_locations where business_id=new.business_id;
 if acc is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended('subscription-account:'||acc::text,0));
 select * into s from private.business_subscriptions where account_id=acc;
 if s.account_id is null then raise exception using message='SUBSCRIPTION_REQUIRED';end if;
 if s.period_end<=clock_timestamp() then raise exception using message='SUBSCRIPTION_EXPIRED';end if;
 select count(*) into n from public.business_members where business_id=new.business_id and role='operator' and is_active;
 if n>=s.max_workers_per_location then raise exception using message='WORKER_LIMIT_REACHED';end if;
 return new;
end;$quota$;
alter function private.enforce_worker_capacity() owner to work_tracking_subscription;
revoke all on function private.enforce_worker_capacity() from public,anon,authenticated,service_role;
create trigger enforce_worker_capacity before insert or update on public.business_members for each row execute function private.enforce_worker_capacity();
revoke create on schema private,public from work_tracking_locations;
revoke create on schema private from work_tracking_subscription;
revoke work_tracking_locations,work_tracking_subscription from postgres;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.businesses','INSERT') or has_any_column_privilege('authenticated','public.business_members','INSERT')
 or has_function_privilege('anon','public.write_subscription_location(jsonb)','EXECUTE') or has_function_privilege('authenticated','private.enforce_worker_capacity()','EXECUTE')
 or pg_has_role('postgres','work_tracking_locations','SET') or pg_has_role('postgres','work_tracking_subscription','SET')
 or pg_has_role('authenticated','work_tracking_locations','MEMBER') then raise exception 'Locations privilege verification failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
select true as locations_ready,true as worker_capacity_ready,false as real_payments_enabled;
