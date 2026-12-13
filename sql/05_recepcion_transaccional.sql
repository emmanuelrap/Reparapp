-- Revision: reception-grant-order-20261005
-- Incremental reception RPC after 00 + 04. Run this entire file once in SQL Editor.
-- Does not replace security, seed data, change Auth or enable direct client writes.
-- Contract: docs/first-slice-contract.md, receive_job.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $preflight$
declare name text; relation oid;
begin
  if current_user <> 'postgres' then raise exception 'Run as postgres in Supabase SQL Editor; no changes applied.'; end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'work_tracking_receiver')
    or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='public' and p.proname='receive_job') or (n.nspname='private' and p.proname like 'receive_%')) then
    raise exception 'Reception objects already exist. Stop and review; this script never replaces them.';
  end if;
  if pg_catalog.to_regprocedure('auth.uid()') is null or pg_catalog.to_regprocedure('pg_catalog.sha256(bytea)') is null then
    raise exception 'Required Auth/SHA-256 functions missing.';
  end if;
  foreach name in array array['public.profiles','public.business_members','public.businesses','public.customers',
    'public.vehicles','public.jobs','public.job_vehicle_details','public.job_events','private.operation_receipts'] loop
    relation := pg_catalog.to_regclass(name);
    if relation is null or not (select relrowsecurity from pg_catalog.pg_class where oid=relation) then
      raise exception 'Missing protected table %. Install 00 and 04 first.', name;
    end if;
    if pg_catalog.has_table_privilege('authenticated',relation,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      or pg_catalog.has_any_column_privilege('authenticated',relation,'INSERT,UPDATE,REFERENCES')
      or pg_catalog.has_table_privilege('anon',relation,'SELECT,INSERT,UPDATE,DELETE') then
      raise exception 'Unexpected client grants on %. Stop and review.', name;
    end if;
    if name <> 'private.operation_receipts' and not pg_catalog.has_table_privilege('authenticated',relation,'SELECT') then
      raise exception 'Read access missing on %. Install 04 first.', name;
    end if;
  end loop;
  if pg_catalog.has_schema_privilege('authenticated','private','USAGE,CREATE')
    or pg_catalog.has_schema_privilege('anon','private','USAGE,CREATE') then
    raise exception 'Unexpected private schema exposure.';
  end if;
end;
$preflight$;

-- Definer is not postgres/table owner: no login, no role administration, no RLS bypass.
create role work_tracking_receiver nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_receiver to postgres;
grant usage on schema public, private, auth to work_tracking_receiver;
grant create on schema public to work_tracking_receiver; -- temporary, only for owner transfer
-- Auth uid reads JWT context, never user-editable metadata.
grant execute on function auth.uid() to work_tracking_receiver;
grant select on public.profiles, public.business_members, public.businesses to work_tracking_receiver;
grant select, insert on public.customers, public.vehicles, public.jobs, public.job_vehicle_details, public.job_events to work_tracking_receiver;
grant select, insert on private.operation_receipts to work_tracking_receiver;
grant update (result) on private.operation_receipts to work_tracking_receiver;

create policy receiver_profile on public.profiles for select to work_tracking_receiver using (id=(select auth.uid()));
create policy receiver_membership on public.business_members for select to work_tracking_receiver
  using (user_id=(select auth.uid()) and is_active);
create policy receiver_businesses_read on public.businesses for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_customers_read on public.customers for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=customers.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_customers_insert on public.customers for insert to work_tracking_receiver with check (exists (select 1 from public.business_members m where m.business_id=customers.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())) and created_by=(select auth.uid()) and updated_by=(select auth.uid()) and version=1);
create policy receiver_vehicles_read on public.vehicles for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_vehicles_insert on public.vehicles for insert to work_tracking_receiver with check (exists (select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())) and created_by=(select auth.uid()) and updated_by=(select auth.uid()) and version=1);
create policy receiver_jobs_read on public.jobs for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_jobs_insert on public.jobs for insert to work_tracking_receiver with check (exists (select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())) and created_by=(select auth.uid()) and updated_by=(select auth.uid()) and version=1 and status='new');
create policy receiver_job_vehicle_details_read on public.job_vehicle_details for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=job_vehicle_details.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_job_vehicle_details_insert on public.job_vehicle_details for insert to work_tracking_receiver with check (exists (select 1 from public.business_members m where m.business_id=job_vehicle_details.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_job_events_read on public.job_events for select to work_tracking_receiver using (exists (select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_job_events_insert on public.job_events for insert to work_tracking_receiver with check (exists (select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())) and actor_user_id=(select auth.uid()) and event_type='job_received' and job_version=1);
create policy receiver_receipt_read on private.operation_receipts for select to work_tracking_receiver using (actor_user_id=(select auth.uid()) and operation_type='receive_job' and exists (select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_receipt_insert on private.operation_receipts for insert to work_tracking_receiver with check (actor_user_id=(select auth.uid()) and operation_type='receive_job' and exists (select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));
create policy receiver_receipt_result on private.operation_receipts for update to work_tracking_receiver using (actor_user_id=(select auth.uid()) and operation_type='receive_job' and exists (select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid()))) with check (actor_user_id=(select auth.uid()) and operation_type='receive_job' and exists (select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists (select 1 from public.profiles p where p.id=(select auth.uid())));

create function private.receive_object(value jsonb, allowed text[], field text) returns void
language plpgsql security invoker set search_path = '' as $body$
begin
  if value is null or pg_catalog.jsonb_typeof(value) <> 'object' then
    raise exception using message='VALIDATION_ERROR', detail=field;
  end if;
  if exists (select 1 from pg_catalog.jsonb_object_keys(value) as k(name) where not (k.name=any(allowed))) then
    raise exception using message='VALIDATION_ERROR', detail=field;
  end if;
end;
$body$;
create function private.receive_text(value jsonb, field text, max_length integer, required boolean default false) returns text
language plpgsql security invoker set search_path = '' as $body$
declare result text; whitespace text;
begin
  if (value is null or value='null'::jsonb) and not required then return null; end if;
  if value is null or pg_catalog.jsonb_typeof(value)<>'string' then
    raise exception using message='VALIDATION_ERROR', detail=field;
  end if;
  -- ECMAScript trim whitespace, matching the app normalizer (Unicode code points).
  select pg_catalog.string_agg(pg_catalog.chr(cp),'') into whitespace from
    pg_catalog.unnest(array[9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279]) as codes(cp);
  result := pg_catalog.btrim(value #>> '{}', whitespace);
  if pg_catalog.char_length(result)>max_length or (required and result='') then
    raise exception using message='VALIDATION_ERROR', detail=field;
  end if;
  return nullif(result,'');
end;
$body$;
create function private.receive_uuid(value jsonb, field text) returns uuid
language plpgsql security invoker set search_path = '' as $body$
begin
  if value is null or pg_catalog.jsonb_typeof(value)<>'string' or
    (value #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using message='VALIDATION_ERROR', detail=field;
  end if;
  return (value #>> '{}')::uuid;
end;
$body$;
create function private.receive_normalize(r jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $body$
declare c jsonb; v jsonb; duration numeric; planned text; parsed_date date;
begin
  perform private.receive_object(r,array['business_id','operation_key','customer','vehicle','intake_reason','internal_note','estimated_duration_minutes','planned_delivery_date'],'request');
  c := r->'customer'; v := r->'vehicle';
  perform private.receive_object(c,array['mode','id','name','phone','address','internal_note'],'customer');
  if c->>'mode'='existing' then
    perform private.receive_object(c,array['mode','id'],'customer');
    c := pg_catalog.jsonb_build_object('mode','existing','id',private.receive_uuid(c->'id','customer.id'));
  elsif c->>'mode'='new' then
    perform private.receive_object(c,array['mode','name','phone','address','internal_note'],'customer');
    c := pg_catalog.jsonb_build_object('mode','new','name',private.receive_text(c->'name','customer.name',200,true),
      'phone',private.receive_text(c->'phone','customer.phone',40),'address',private.receive_text(c->'address','customer.address',500),
      'internal_note',private.receive_text(c->'internal_note','customer.internal_note',4000));
  else raise exception using message='VALIDATION_ERROR', detail='customer.mode'; end if;
  perform private.receive_object(v,array['mode','id','description','brand','model','plate','internal_note'],'vehicle');
  if v->>'mode'='existing' then
    perform private.receive_object(v,array['mode','id'],'vehicle');
    v := pg_catalog.jsonb_build_object('mode','existing','id',private.receive_uuid(v->'id','vehicle.id'));
  elsif v->>'mode'='new' then
    perform private.receive_object(v,array['mode','description','brand','model','plate','internal_note'],'vehicle');
    v := pg_catalog.jsonb_build_object('mode','new','description',private.receive_text(v->'description','vehicle.description',200,true),
      'brand',private.receive_text(v->'brand','vehicle.brand',100),'model',private.receive_text(v->'model','vehicle.model',100),
      'plate',private.receive_text(v->'plate','vehicle.plate',30),'internal_note',private.receive_text(v->'internal_note','vehicle.internal_note',4000));
  else raise exception using message='VALIDATION_ERROR', detail='vehicle.mode'; end if;
  if r ? 'estimated_duration_minutes' and r->'estimated_duration_minutes'<>'null'::jsonb then
    if pg_catalog.jsonb_typeof(r->'estimated_duration_minutes')<>'number' then
      raise exception using message='VALIDATION_ERROR', detail='estimated_duration_minutes';
    end if;
    duration := (r->>'estimated_duration_minutes')::numeric;
    if duration<>pg_catalog.trunc(duration) or duration<1 or duration>2147483647 then
      raise exception using message='VALIDATION_ERROR', detail='estimated_duration_minutes';
    end if;
  end if;
  planned := private.receive_text(r->'planned_delivery_date','planned_delivery_date',10);
  if planned is not null then
    begin
      if planned !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid date'; end if;
      parsed_date := planned::date;
      if pg_catalog.to_char(parsed_date,'YYYY-MM-DD')<>planned then raise exception 'Invalid date'; end if;
    exception when others then raise exception using message='VALIDATION_ERROR', detail='planned_delivery_date'; end;
  end if;
  return pg_catalog.jsonb_build_object('business_id',private.receive_uuid(r->'business_id','business_id'),
    'operation_key',private.receive_uuid(r->'operation_key','operation_key'),'customer',c,'vehicle',v,
    'intake_reason',private.receive_text(r->'intake_reason','intake_reason',2000,true),
    'internal_note',private.receive_text(r->'internal_note','internal_note',4000),
    'estimated_duration_minutes',duration::integer,'planned_delivery_date',planned);
end;
$body$;

create function public.receive_job(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $body$
declare actor uuid := auth.uid(); r jsonb; biz uuid; op uuid; hash text;
  receipt uuid; existing_hash text; v_result jsonb; customer uuid; vehicle uuid; job uuid;
begin
  if actor is null then raise exception using message='AUTH_REQUIRED'; end if;
  r := private.receive_normalize(p_request);
  biz := (r->>'business_id')::uuid; op := (r->>'operation_key')::uuid;
  -- Reauthorize before every replay; JWT carries identity, not workshop permissions.
  if not exists (select 1 from public.profiles p where p.id=actor)
    or not exists (select 1 from public.business_members m join public.businesses b on b.id=m.business_id
      where m.user_id=actor and m.business_id=biz and m.is_active and m.role in ('owner','operator') and b.industry='workshop') then
    raise exception using message='ACCESS_DENIED';
  end if;
  hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    pg_catalog.jsonb_build_object('contract_version',1,'request',r)::text,'UTF8')),'hex');
  -- Unique index serializes concurrent identical intentions. No partial receipt is committed.
  insert into private.operation_receipts(business_id,actor_user_id,operation_type,operation_key,request_hash,result)
    values(biz,actor,'receive_job',op,hash,'{}'::jsonb)
    on conflict (business_id,actor_user_id,operation_type,operation_key) do nothing returning id into receipt;
  if receipt is null then
    select saved.request_hash,saved.result into existing_hash,v_result from private.operation_receipts saved
      where saved.business_id=biz and saved.actor_user_id=actor and saved.operation_type='receive_job' and saved.operation_key=op;
    if existing_hash is distinct from hash then raise exception using message='IDEMPOTENCY_CONFLICT'; end if;
    if v_result is null or not (v_result ?& array['job_id','customer_id','vehicle_id','job_version','status']) then
      raise exception 'Incomplete reception receipt';
    end if;
    return pg_catalog.jsonb_build_object('ok',true,'replayed',true,'data',v_result);
  end if;
  if r->'customer'->>'mode'='existing' then
    select c.id into customer from public.customers c where c.business_id=biz and c.id=(r->'customer'->>'id')::uuid and c.archived_at is null;
    if customer is null then raise exception using message='REFERENCE_UNAVAILABLE'; end if;
  else
    insert into public.customers(business_id,name,phone,address,internal_note,created_by,updated_by)
      values(biz,r->'customer'->>'name',r->'customer'->>'phone',r->'customer'->>'address',r->'customer'->>'internal_note',actor,actor) returning id into customer;
  end if;
  if r->'vehicle'->>'mode'='existing' then
    select v.id into vehicle from public.vehicles v where v.business_id=biz and v.id=(r->'vehicle'->>'id')::uuid and v.archived_at is null;
    if vehicle is null then raise exception using message='REFERENCE_UNAVAILABLE'; end if;
  else
    insert into public.vehicles(business_id,description,brand,model,plate,internal_note,created_by,updated_by)
      values(biz,r->'vehicle'->>'description',r->'vehicle'->>'brand',r->'vehicle'->>'model',r->'vehicle'->>'plate',r->'vehicle'->>'internal_note',actor,actor) returning id into vehicle;
  end if;
  insert into public.jobs(business_id,customer_id,intake_reason,internal_note,estimated_duration_minutes,planned_delivery_date,created_by,updated_by)
    values(biz,customer,r->>'intake_reason',r->>'internal_note',(r->>'estimated_duration_minutes')::integer,(r->>'planned_delivery_date')::date,actor,actor) returning id into job;
  insert into public.job_vehicle_details(business_id,job_id,vehicle_id) values(biz,job,vehicle);
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data)
    values(biz,job,'job_received',actor,1,pg_catalog.jsonb_build_object('customer_id',customer,'vehicle_id',vehicle));
  v_result := pg_catalog.jsonb_build_object('job_id',job,'customer_id',customer,'vehicle_id',vehicle,'job_version',1,'status','new');
  update private.operation_receipts set result=v_result where id=receipt;
  if not found then raise exception 'Reception receipt not finalized'; end if;
  return pg_catalog.jsonb_build_object('ok',true,'replayed',false,'data',v_result);
end;
$body$;

-- New functions have PUBLIC execution by default: close it inside the same transaction.
revoke all on function private.receive_object(jsonb,text[],text), private.receive_text(jsonb,text,integer,boolean),
  private.receive_uuid(jsonb,text), private.receive_normalize(jsonb), public.receive_job(jsonb) from public, anon, authenticated, service_role;
grant execute on function private.receive_object(jsonb,text[],text), private.receive_text(jsonb,text,integer,boolean),
  private.receive_uuid(jsonb,text), private.receive_normalize(jsonb) to work_tracking_receiver;
-- Grant as original owner before transferring ownership and revoking membership.
-- The Supabase postgres installer is not a PostgreSQL superuser.
grant execute on function public.receive_job(jsonb) to authenticated;
alter function public.receive_job(jsonb) owner to work_tracking_receiver;
revoke create on schema public from work_tracking_receiver;
revoke work_tracking_receiver from postgres;

-- Structural boundary checks, not runtime/tenant/concurrency proof.
do $verification$
begin
  if pg_catalog.has_function_privilege('anon','public.receive_job(jsonb)','EXECUTE')
    or not pg_catalog.has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE')
    or pg_catalog.has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE')
    or pg_catalog.has_table_privilege('authenticated','private.operation_receipts','SELECT,INSERT,UPDATE,DELETE')
    or exists (select 1 from pg_catalog.pg_roles where rolname='work_tracking_receiver' and (rolcanlogin or rolbypassrls or rolsuper)) then
    raise exception 'Reception boundary verification failed; transaction rolled back.';
  end if;
end;
$verification$;
commit;
notify pgrst, 'reload schema';
select pg_catalog.has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE') as authenticated_receive,
  pg_catalog.has_function_privilege('anon','public.receive_job(jsonb)','EXECUTE') as anon_receive,
  pg_catalog.has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE') as direct_job_write;
