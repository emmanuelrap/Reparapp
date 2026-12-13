-- Incremental customer -> vehicles relationship after 00 + 04 + 05 + 06.
-- Run whole file once as postgres. No Auth changes, deletes or historical job rewrites.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
declare f record;
begin
  if current_user <> 'postgres' then raise exception 'Run as postgres; no changes applied.'; end if;
  select p.* into f from pg_catalog.pg_proc p where p.oid=pg_catalog.to_regprocedure('public.receive_job(jsonb)');
  if not found or f.proowner <> 'work_tracking_receiver'::regrole or not f.prosecdef
    or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.replace(pg_catalog.replace(f.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex') <> 'c2d1643b2afa2900a0ed63e463eaf2209620c6ff260af1d8da8dd6df116f64d3' then
    raise exception 'Expected reception after SQL 06. Stop; no changes applied.';
  end if;
  if exists(select 1 from pg_catalog.pg_attribute where attrelid='public.vehicles'::regclass and attname='customer_id' and not attisdropped)
    or pg_catalog.to_regclass('public.customer_vehicle_options') is not null then
    raise exception 'Customer vehicle relationship already exists. Stop; no objects replaced.';
  end if;
  if pg_catalog.pg_has_role(current_user,'work_tracking_receiver','SET') then raise exception 'Unexpected installer membership.'; end if;
  if not (select relrowsecurity from pg_catalog.pg_class where oid='public.vehicles'::regclass)
    or pg_catalog.has_table_privilege('authenticated','public.vehicles','INSERT,UPDATE,DELETE') then
    raise exception 'Expected protected vehicles with no client writes.';
  end if;
end;
$preflight$;

-- Nullable only for pre-existing fiches whose historical client is missing/ambiguous.
alter table public.vehicles add column customer_id uuid;
alter table public.vehicles add constraint vehicles_customer_fk
  foreign key(business_id,customer_id) references public.customers(business_id,id) on delete restrict;
create index vehicles_business_customer_idx on public.vehicles(business_id,customer_id,archived_at,created_at,id);

-- One distinct historical client: associate. No history/several clients: explicit review.
with associations as (
  select d.business_id,d.vehicle_id,min(j.customer_id::text)::uuid as customer_id
  from public.job_vehicle_details d join public.jobs j on j.business_id=d.business_id and j.id=d.job_id
  group by d.business_id,d.vehicle_id having count(distinct j.customer_id)=1
)
update public.vehicles v set customer_id=a.customer_id
from associations a where v.business_id=a.business_id and v.id=a.vehicle_id and v.customer_id is null;

-- Invoker view: caller RLS applies to vehicles, jobs and links.
create view public.customer_vehicle_options with(security_invoker=true) as
select v.*, (select max(j.created_at) from public.job_vehicle_details d join public.jobs j
  on j.business_id=d.business_id and j.id=d.job_id
  where d.business_id=v.business_id and d.vehicle_id=v.id and j.customer_id=v.customer_id) as last_received_at
from public.vehicles v;
revoke all on public.customer_vehicle_options from public,anon,authenticated,service_role;
grant select on public.customer_vehicle_options to authenticated;

alter policy receiver_vehicles_insert on public.vehicles with check (
  exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)
  and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))
  and exists(select 1 from public.customers c where c.business_id=vehicles.business_id and c.id=vehicles.customer_id and c.archived_at is null)
  and created_by=(select private.request_actor_id()) and updated_by=(select private.request_actor_id()) and version=1
);

grant work_tracking_receiver to postgres;
do $rpc_patch$
declare definition text; old_fragment text; new_fragment text;
begin
  definition:=pg_catalog.pg_get_functiondef('public.receive_job(jsonb)'::regprocedure);
  old_fragment:='and v.archived_at is null;';
  new_fragment:='and v.archived_at is null and v.customer_id=customer;';
  if pg_catalog.strpos(definition,old_fragment)=0 then raise exception 'Unexpected existing vehicle lookup.'; end if;
  definition:=pg_catalog.replace(definition,old_fragment,new_fragment);
  old_fragment:='insert into public.vehicles(business_id,description,brand,model,plate,internal_note,created_by,updated_by)';
  new_fragment:='insert into public.vehicles(business_id,customer_id,description,brand,model,plate,internal_note,created_by,updated_by)';
  if pg_catalog.strpos(definition,old_fragment)=0 then raise exception 'Unexpected new vehicle insert.'; end if;
  definition:=pg_catalog.replace(definition,old_fragment,new_fragment);
  old_fragment:='values(biz,r->''vehicle''->>''description''';
  new_fragment:='values(biz,customer,r->''vehicle''->>''description''';
  if pg_catalog.strpos(definition,old_fragment)=0 then raise exception 'Unexpected new vehicle values.'; end if;
  definition:=pg_catalog.replace(definition,old_fragment,new_fragment);
  execute definition;
end;
$rpc_patch$;
revoke work_tracking_receiver from postgres;
do $verification$
begin
  if pg_catalog.has_table_privilege('authenticated','public.vehicles','INSERT,UPDATE,DELETE')
    or pg_catalog.has_table_privilege('anon','public.customer_vehicle_options','SELECT')
    or pg_catalog.has_table_privilege('authenticated','public.customer_vehicle_options','INSERT,UPDATE,DELETE')
    or not pg_catalog.has_table_privilege('authenticated','public.customer_vehicle_options','SELECT')
    or not pg_catalog.has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE')
    or pg_catalog.pg_has_role('postgres','work_tracking_receiver','SET') then
    raise exception 'Relationship boundary verification failed; transaction rolled back.';
  end if;
end;
$verification$;
commit;
notify pgrst,'reload schema';
select true as customer_vehicle_relationship_ready,
  pg_catalog.has_table_privilege('authenticated','public.customer_vehicle_options','SELECT') as authenticated_vehicle_options,
  pg_catalog.has_table_privilege('authenticated','public.vehicles','INSERT,UPDATE,DELETE') as direct_vehicle_write,
  (select count(*) from public.vehicles where customer_id is null) as unassigned_vehicles;
