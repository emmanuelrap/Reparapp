-- SQL33: subscriptions persist; NO money is collected. Simulation is explicitly enabled
-- by this development installer. Disable private.subscription_settings.simulation_enabled
-- before any commercial deployment. Never promote a simulated receipt to a paid one.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('private.request_actor_id()') is null then raise exception 'Run as postgres after the access/identity modules'; end if;
 if to_regclass('private.subscription_accounts') is not null or exists(select 1 from pg_roles where rolname='work_tracking_subscription') then raise exception 'Subscription module already exists; never reinstall';end if;
end;$preflight$;
create role work_tracking_subscription nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_subscription to postgres;
grant usage,create on schema public,private to work_tracking_subscription;
grant execute on function private.request_actor_id() to work_tracking_subscription;
grant select(business_id,user_id,role,is_active) on public.business_members to work_tracking_subscription;
create policy subscription_scope_read on public.business_members for select to work_tracking_subscription using(true);

create table private.subscription_settings(singleton boolean primary key default true check(singleton),simulation_enabled boolean not null);
insert into private.subscription_settings values(true,true);
create table private.subscription_accounts(
 id uuid primary key,owner_id uuid not null references auth.users(id),created_at timestamptz not null default now()
);
create index subscription_owner on private.subscription_accounts(owner_id);
create table private.subscription_locations(
 business_id uuid primary key references public.businesses(id),account_id uuid not null references private.subscription_accounts(id)
);
create index subscription_location_account on private.subscription_locations(account_id);
create table private.business_subscriptions(
 account_id uuid primary key references private.subscription_accounts(id),plan_code text not null check(plan_code in('personal','business','enterprise')),
 terms_version integer not null check(terms_version>0),version integer not null check(version>0),
 period_start timestamptz not null,period_end timestamptz not null check(period_end>period_start),
 source text not null check(source in('simulation','provider','contract')),
 max_locations integer not null check(max_locations>0),max_workers_per_location integer not null check(max_workers_per_location>=0)
);
create table private.subscription_orders(
 operation_key uuid primary key,actor_id uuid not null references auth.users(id),business_id uuid not null references public.businesses(id),
 account_id uuid not null references private.subscription_accounts(id),request jsonb not null,receipt jsonb not null,created_at timestamptz not null default now(),
 payment_status text not null check(payment_status in('simulated','pending','approved','rejected'))
);
create index subscription_orders_actor on private.subscription_orders(actor_id);
create index subscription_orders_business on private.subscription_orders(business_id);
create index subscription_orders_account on private.subscription_orders(account_id);
do $tables$ declare t text;begin
 foreach t in array array['subscription_settings','subscription_accounts','subscription_locations','business_subscriptions','subscription_orders'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('alter table private.%I force row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on private.%I to work_tracking_subscription',t);
  execute format('create policy subscription_internal_read on private.%I for select to work_tracking_subscription using(true)',t);
  if t<>'subscription_settings' then execute format('alter table private.%I owner to work_tracking_subscription',t);end if;
 end loop;
end;$tables$;
create policy subscription_settings_admin on private.subscription_settings for all to postgres using(true) with check(true);
grant insert on private.subscription_accounts,private.subscription_locations,private.business_subscriptions,private.subscription_orders to work_tracking_subscription;
grant update on private.business_subscriptions to work_tracking_subscription;
create policy subscription_account_insert on private.subscription_accounts for insert to work_tracking_subscription with check(owner_id=private.request_actor_id());
create policy subscription_location_insert on private.subscription_locations for insert to work_tracking_subscription with check(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id()));
create policy subscription_plan_insert on private.business_subscriptions for insert to work_tracking_subscription with check(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id()));
create policy subscription_plan_update on private.business_subscriptions for update to work_tracking_subscription using(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id())) with check(exists(select 1 from private.subscription_accounts a where a.id=account_id and a.owner_id=private.request_actor_id()));
create policy subscription_order_insert on private.subscription_orders for insert to work_tracking_subscription with check(actor_id=private.request_actor_id());

create function private.subscription_offer_catalog() returns jsonb language sql immutable set search_path='' as $catalog$
 select '{"price_version":1,"currency":"MXN","provisional":true,"plans":[{"code":"personal","periods":[{"months":1,"amount_cents":29900},{"months":3,"amount_cents":79900},{"months":12,"amount_cents":299900}]},{"code":"business","periods":[{"months":1,"amount_cents":59900},{"months":3,"amount_cents":159900},{"months":12,"amount_cents":599900}]}]}'::jsonb;
$catalog$;
alter function private.subscription_offer_catalog() owner to work_tracking_subscription;
revoke all on function private.subscription_offer_catalog() from public,anon,authenticated,service_role;
create function public.subscription_checkout(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid;biz uuid;act text;acc uuid;op uuid;plan text;months integer;expected integer;current_plan private.business_subscriptions;old_order private.subscription_orders;
 starts timestamptz;ends timestamptz;answer jsonb;locations integer;workers integer;sim_enabled boolean;catalog jsonb;amount integer;
begin
 if jsonb_typeof(p_request) is distinct from 'object' or (p_request-array['action','business_id','operation_key','plan_code','months','expected_version','price_version','quoted_amount_cents','acknowledge_simulation'])<>'{}'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
 if jsonb_typeof(p_request->'business_id') is distinct from 'string' or (p_request->>'business_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using message='VALIDATION_ERROR';end if;
 biz:=(p_request->>'business_id')::uuid;actor:=private.request_actor_id();act:=p_request->>'action';
 if actor is null or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active and m.role='owner') then raise exception using message='ACCESS_DENIED';end if;
 -- Serializes account creation and operations, including different keys with the same expected version.
 perform pg_advisory_xact_lock(hashtextextended('subscription-location:'||biz::text,0));
 select l.account_id into acc from private.subscription_locations l where l.business_id=biz;
 if acc is not null then
  if not exists(select 1 from private.subscription_accounts a where a.id=acc and a.owner_id=actor) then raise exception using message='ACCESS_DENIED';end if;
  perform pg_advisory_xact_lock(hashtextextended('subscription-account:'||acc::text,0));
  select * into current_plan from private.business_subscriptions s where s.account_id=acc;
 end if;
 select simulation_enabled into sim_enabled from private.subscription_settings where singleton;
 catalog:=private.subscription_offer_catalog();
 if act='read' then
  if (p_request-array['action','business_id'])<>'{}'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
  return jsonb_build_object('business_id',biz,'account_id',acc,'simulation_enabled',coalesce(sim_enabled,false),'server_now',now(),'catalog',catalog,'subscription',case when current_plan.account_id is null then null else to_jsonb(current_plan) end);
 end if;
 if act is distinct from 'checkout' or p_request->'acknowledge_simulation' is distinct from 'true'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
 if jsonb_typeof(p_request->'operation_key') is distinct from 'string' or (p_request->>'operation_key') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using message='VALIDATION_ERROR';end if;
 op:=(p_request->>'operation_key')::uuid;plan:=p_request->>'plan_code';
 if plan is null or plan not in('personal','business') or p_request->>'months' not in('1','3','12') or jsonb_typeof(p_request->'months') is distinct from 'number'
 or jsonb_typeof(p_request->'expected_version') is distinct from 'number' or (p_request->>'expected_version') !~ '^[0-9]{1,9}$' then raise exception using message='VALIDATION_ERROR';end if;
 if not(p_request?'months') then raise exception using message='VALIDATION_ERROR';end if;
 months:=(p_request->>'months')::integer;expected:=(p_request->>'expected_version')::integer;
 -- Global key lock avoids cross-scope key collisions before touching state.
 perform pg_advisory_xact_lock(hashtextextended('subscription-order:'||op::text,0));
 select * into old_order from private.subscription_orders o where o.operation_key=op;
 if found then
  if old_order.actor_id<>actor or old_order.business_id<>biz or old_order.request is distinct from p_request then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  return jsonb_build_object('ok',true,'replayed',true,'receipt',old_order.receipt);
 end if;
 if p_request->'price_version' is distinct from catalog->'price_version' then raise exception using message='PRICE_CHANGED';end if;
 select (period->>'amount_cents')::integer into amount from jsonb_array_elements(catalog->'plans') offer cross join lateral jsonb_array_elements(offer->'periods') period where offer->>'code'=plan and (period->>'months')::integer=months;
 if amount is null or p_request->'quoted_amount_cents' is distinct from to_jsonb(amount) then raise exception using message='PRICE_CHANGED';end if;
 if sim_enabled is distinct from true then raise exception using message='PAYMENT_NOT_CONFIGURED';end if;
 if expected<>coalesce(current_plan.version,0) then raise exception using message='VERSION_CONFLICT';end if;
 if current_plan.account_id is not null and current_plan.source<>'simulation' then raise exception using message='CONTRACT_REQUIRED';end if;
 if current_plan.account_id is not null and current_plan.period_end>now() and current_plan.plan_code<>plan then raise exception using message='ACTIVE_PLAN_CHANGE';end if;
 if acc is null then
  acc:=gen_random_uuid();insert into private.subscription_accounts(id,owner_id) values(acc,actor);
  insert into private.subscription_locations(business_id,account_id) values(biz,acc);
 end if;
 select count(*) into locations from private.subscription_locations l where l.account_id=acc;
 select coalesce(max(q.n),0) into workers from(select count(*) as n from public.business_members m join private.subscription_locations l on l.business_id=m.business_id where l.account_id=acc and m.is_active and m.role='operator' group by m.business_id) q;
 if locations>(case when plan='personal' then 1 else 3 end) or workers>(case when plan='personal' then 0 else 5 end) then raise exception using message='PLAN_CAPACITY_EXCEEDED';end if;
 starts:=greatest(now(),coalesce(current_plan.period_end,now()));
 -- Calendar months in UTC, not an approximate number of days. Preserve previously purchased time.
 ends:=((starts at time zone 'UTC')+make_interval(months=>months)) at time zone 'UTC';
 -- TODO(subscription-provider): create a server-side order with an authoritative price;
 -- wait for authenticated provider approval, reconcile/deduplicate events, then apply
 -- the period atomically. DO NOT turn this simulation path into approval from client JSON.
 insert into private.business_subscriptions values(acc,plan,1,expected+1,starts,ends,'simulation',case when plan='personal' then 1 else 3 end,case when plan='personal' then 0 else 5 end)
 on conflict(account_id) do update set plan_code=excluded.plan_code,terms_version=excluded.terms_version,version=excluded.version,
 period_start=case when private.business_subscriptions.period_end>now() then private.business_subscriptions.period_start else excluded.period_start end,
 period_end=excluded.period_end,source=excluded.source,max_locations=excluded.max_locations,max_workers_per_location=excluded.max_workers_per_location;
 answer:=jsonb_build_object('business_id',biz,'account_id',acc,'operation_key',op,'plan_code',plan,'months',months,'version',expected+1,'period_start',starts,'period_end',ends,'payment_status','simulated','charged',false,'amount_cents',amount,'currency','MXN','price_version',catalog->'price_version');
 insert into private.subscription_orders(operation_key,actor_id,business_id,account_id,request,receipt,payment_status) values(op,actor,biz,acc,p_request,answer,'simulated');
 return jsonb_build_object('ok',true,'replayed',false,'receipt',answer);
end;$body$;
alter function public.subscription_checkout(jsonb) owner to work_tracking_subscription;
revoke all on function public.subscription_checkout(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.subscription_checkout(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_subscription;
revoke work_tracking_subscription from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.subscription_checkout(jsonb)','EXECUTE')
 or has_function_privilege('anon','public.subscription_checkout(jsonb)','EXECUTE')
 or has_table_privilege('authenticated','private.business_subscriptions','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','private.subscription_settings','UPDATE')
 or pg_has_role('authenticated','work_tracking_subscription','MEMBER')
 or pg_has_role('postgres','work_tracking_subscription','SET') then raise exception 'Subscription privilege verification failed: %',jsonb_build_object('authenticated_execute',has_function_privilege('authenticated','public.subscription_checkout(jsonb)','EXECUTE'),'anon_execute',has_function_privilege('anon','public.subscription_checkout(jsonb)','EXECUTE'),'direct_subscription',has_table_privilege('authenticated','private.business_subscriptions','SELECT,INSERT,UPDATE,DELETE'),'settings_update',has_table_privilege('authenticated','private.subscription_settings','UPDATE'),'authenticated_role',pg_has_role('authenticated','work_tracking_subscription','MEMBER'),'installer_set',pg_has_role('postgres','work_tracking_subscription','SET'));end if;
 if (select count(*) from pg_class where oid in('private.subscription_settings'::regclass,'private.subscription_accounts'::regclass,'private.subscription_locations'::regclass,'private.business_subscriptions'::regclass,'private.subscription_orders'::regclass) and relrowsecurity and relforcerowsecurity)<>5 then raise exception 'Subscription RLS verification failed';end if;
end;$verify$;
notify pgrst,'reload schema';
commit;
select true as subscription_checkout_ready,true as simulated_checkout_enabled,false as real_payments_enabled;
