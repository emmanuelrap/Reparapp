-- GENERATED from canonical SQL08/09/10. Do not edit embedded modules by hand.
-- Development project with SQL00/04/05/06/07 already installed. Run entire file as postgres.
-- Applies missing modules only; validates known installed RPCs and refuses partial/unrecognized state.
-- One transaction: no cloud credentials, seeds, deletes or previous installer reexecution.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $bundle$
declare s8 boolean;s9 boolean;s10 boolean;current_stage integer;t text;f record;expected record;
begin
 if current_user<>'postgres' then raise exception 'Run as postgres; no changes applied';end if;
 if to_regclass('public.customer_vehicle_options') is null or to_regprocedure('private.request_actor_id()') is null then raise exception 'Requires protected reception and SQL07; do not install base again';end if;
 s8:=to_regclass('public.job_items') is not null or to_regprocedure('public.add_job_item(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_items');
 s9:=to_regprocedure('private.receive_with_services(jsonb)') is not null or exists(select 1 from pg_attribute where attrelid=to_regclass('public.job_items') and attname='service_status' and not attisdropped);
 s10:=to_regprocedure('public.edit_job_service(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_service_editor') or exists(select 1 from pg_attribute where attrelid=to_regclass('public.job_items') and attname='item_version' and not attisdropped);
 if (s9 and not s8) or (s10 and not s9) then raise exception 'Partial module sequence; stop and review';end if;
 if s8 then
  if to_regclass('public.service_templates') is null or to_regclass('private.job_item_receipts') is null or to_regprocedure('public.add_job_item(jsonb)') is null then raise exception 'Partial SQL08; stop and review';end if;
 end if;
 if s9 and (to_regprocedure('private.receive_with_services(jsonb)') is null or not exists(select 1 from pg_attribute where attrelid=to_regclass('public.job_items') and attname='service_status' and not attisdropped)) then raise exception 'Partial SQL09; stop and review';end if;
 if s10 and (to_regclass('private.service_edit_receipts') is null or to_regprocedure('public.edit_job_service(jsonb)') is null or not exists(select 1 from pg_attribute where attrelid=to_regclass('public.job_items') and attname='item_version' and not attisdropped)) then raise exception 'Partial SQL10; stop and review';end if;
 foreach t in array array['public.profiles','public.business_members','public.jobs','public.job_events'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) then raise exception 'Missing protected prerequisite %',t;end if;
 end loop;
 if s8 then
  foreach t in array array['public.job_items','public.service_templates','private.job_item_receipts'] loop
   if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) or has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',t,'INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated',t,'UPDATE') then raise exception 'Unexpected permissions on %',t;end if;
  end loop;
 end if;
 if s8 and has_table_privilege('authenticated','private.job_item_receipts','SELECT') then raise exception 'Unexpected private receipt access';end if;
 if s10 and (not coalesce((select relrowsecurity from pg_class where oid=to_regclass('private.service_edit_receipts')),false) or has_table_privilege('anon','private.service_edit_receipts','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','private.service_edit_receipts','SELECT,INSERT,UPDATE,DELETE')) then raise exception 'Unexpected service receipt access';end if;
 foreach t in array array['public.receive_job(jsonb)','public.add_job_item(jsonb)','public.edit_job_service(jsonb)'] loop
  if to_regprocedure(t) is not null and (not has_function_privilege('authenticated',t,'EXECUTE') or has_function_privilege('anon',t,'EXECUTE')) then raise exception 'Unexpected API permissions %',t;end if;
 end loop;
 current_stage:=case when s10 then 10 when s9 then 9 when s8 then 8 else 0 end;
 for expected in select * from (values
  (8,'public.add_job_item(jsonb)','work_tracking_items','e23d68ecf0bd58111d5c9d2f262acc896cde9b94a295c1cf1e5f4f511199a8be',true),
  (8,'public.receive_job(jsonb)','work_tracking_receiver','553e1b061a316f5a1f93ddbbc91afa24bd572469f4126930d0b1ef1205f8b971',true),
  (9,'public.add_job_item(jsonb)','work_tracking_items','2991950e49033bf39185c1fd72b4d5d4cd7c9a7d008723df8c7bc2e0f33f1cec',true),
  (9,'private.receive_with_services(jsonb)','postgres','54dbad874252d15a9c25320401048938087e6a8f4a8002ff52f3590d59934b4e',false),
  (9,'public.receive_job(jsonb)','work_tracking_receiver','ac4c70030e0ca329daa2f1b195333fbae164d3baf44b36270cd576936df9f63d',true),
  (10,'public.add_job_item(jsonb)','work_tracking_items','2991950e49033bf39185c1fd72b4d5d4cd7c9a7d008723df8c7bc2e0f33f1cec',true),
  (10,'public.edit_job_service(jsonb)','work_tracking_service_editor','2527eb503589da77e7142cae6a41d1cd4c30e50766cc522d43f52f8a88fef292',true),
  (10,'private.receive_with_services(jsonb)','postgres','54dbad874252d15a9c25320401048938087e6a8f4a8002ff52f3590d59934b4e',false),
  (10,'public.receive_job(jsonb)','work_tracking_receiver','ac4c70030e0ca329daa2f1b195333fbae164d3baf44b36270cd576936df9f63d',true)
 ) as known(stage,signature,owner,hash,definer) where known.stage=current_stage loop
  select p.* into f from pg_proc p where p.oid=to_regprocedure(expected.signature);
  if not found or pg_get_userbyid(f.proowner)<>expected.owner or f.prosecdef<>expected.definer or f.proconfig is distinct from array['search_path=""']::text[]
   or encode(sha256(convert_to(replace(replace(f.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex')<>expected.hash then raise exception 'Unrecognized installed RPC %; no changes applied',expected.signature;end if;
 end loop;
 foreach t in array array['work_tracking_receiver','work_tracking_items','work_tracking_service_editor'] loop
  if exists(select 1 from pg_roles where rolname=t and (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication or rolinherit)) then raise exception 'Unexpected internal role %',t;end if;
  if exists(select 1 from pg_roles where rolname=t) and pg_has_role('postgres',t,'SET') then raise exception 'Unexpected installer membership %',t;end if;
 end loop;

 -- Source 08_servicios_insumos.sql; SHA256 9ba4369cd629a6da385b0f63d88f8f88ed797f8790f7178d80c8ade8bf7a5b86
 if not s8 then
  execute $install8$

set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
declare t text;
begin
 if current_user <> 'postgres' then raise exception 'Run as postgres; no changes applied.'; end if;
 if to_regprocedure('private.request_actor_id()') is null or to_regclass('public.customer_vehicle_options') is null
   then raise exception 'Install 06 and 07 first.'; end if;
 if exists(select 1 from pg_roles where rolname='work_tracking_items') or to_regclass('public.job_items') is not null
   or to_regclass('public.service_templates') is not null or to_regprocedure('public.add_job_item(jsonb)') is not null
   then raise exception 'Item objects already exist. Stop and review; never replace them.'; end if;
 if has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.jobs','UPDATE')
   then raise exception 'Unexpected direct job write grants.'; end if;
 foreach t in array array['public.profiles','public.business_members','public.jobs','public.job_events'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false)
   or not has_table_privilege('authenticated',t,'SELECT')
   or has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Missing protected prerequisite %',t;end if;
 end loop;
end;$preflight$;
create role work_tracking_items nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_items to postgres;
grant usage on schema public,private to work_tracking_items;
grant create on schema public to work_tracking_items;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),
 private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text) to work_tracking_items;
create table public.service_templates(
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id),
 name text not null check(length(name) between 1 and 200 and name=btrim(name)),
 description text check(length(description) between 1 and 2000),
 unit_price_cents bigint check(unit_price_cents between 0 and 100000000),
 warranty_months integer check(warranty_months between 0 and 120),
 warranty_coverage text check(length(warranty_coverage) between 1 and 2000),
 warranty_exclusions text check(length(warranty_exclusions) between 1 and 2000),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),unique(business_id,id)
);
create table public.job_items(
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),job_id uuid not null,
 kind text not null check(kind in ('service','material')),service_template_id uuid,
 name text not null check(length(name) between 1 and 200 and name=btrim(name)),description text check(length(description) between 1 and 2000),
 note text check(length(note) between 1 and 2000),quantity_milli integer not null check(quantity_milli between 1 and 1000000),
 unit text not null check(length(unit) between 1 and 40), unit_price_cents bigint check(unit_price_cents between 0 and 100000000),
 purchase_cost_cents bigint check(purchase_cost_cents between 0 and 100000000),
 supplied_by text check(supplied_by in ('workshop','customer')),material_status text check(material_status in ('pending','acquired','used')),
 store_name text check(length(store_name) between 1 and 200),purchased_on date,
 warranty_months integer check(warranty_months between 0 and 120),
 warranty_coverage text check(length(warranty_coverage) between 1 and 2000),warranty_exclusions text check(length(warranty_exclusions) between 1 and 2000),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 unique(business_id,id),foreign key(business_id,job_id) references public.jobs(business_id,id) on delete restrict,
 foreign key(business_id,service_template_id) references public.service_templates(business_id,id) on delete restrict,
 check((kind='service' and quantity_milli=1000 and unit='servicio' and purchase_cost_cents is null and supplied_by is null
  and material_status is null and store_name is null and purchased_on is null) or
  (kind='material' and service_template_id is null and supplied_by is not null and material_status is not null))
);
create index job_items_business_job_idx on public.job_items(business_id,job_id,created_at,id);
create index job_items_template_idx on public.job_items(business_id,service_template_id);
create index service_templates_business_name_idx on public.service_templates(business_id,name,id);
create table private.job_item_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 created_at timestamptz not null default now(),primary key(business_id,actor_user_id,operation_key)
);
revoke all on public.service_templates,public.job_items,private.job_item_receipts from public,anon,authenticated,service_role;
alter table public.service_templates enable row level security;
alter table public.job_items enable row level security;
alter table private.job_item_receipts enable row level security;
grant select on public.service_templates,public.job_items to authenticated;
grant select,insert on public.service_templates,public.job_items,private.job_item_receipts to work_tracking_items;
grant update(result) on private.job_item_receipts to work_tracking_items;
grant select on public.profiles,public.business_members,public.jobs to work_tracking_items;
grant update(version,updated_at,updated_by) on public.jobs to work_tracking_items;
grant insert on public.job_events to work_tracking_items;
create policy items_profile on public.profiles for select to work_tracking_items using(id=(select private.request_actor_id()));
create policy items_membership on public.business_members for select to work_tracking_items using(user_id=(select private.request_actor_id()) and is_active);
create policy items_client_read on public.job_items for select to authenticated using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select auth.uid())));
create policy items_internal_read on public.job_items for select to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy items_internal_insert on public.job_items for insert to work_tracking_items with check(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and created_by=(select private.request_actor_id()));
create policy items_client_read on public.service_templates for select to authenticated using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select auth.uid())));
create policy items_internal_read on public.service_templates for select to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy items_internal_insert on public.service_templates for insert to work_tracking_items with check(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and created_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.role='owner' and m.is_active));
create policy items_jobs_read on public.jobs for select to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy items_jobs_update on public.jobs for update to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy items_event_insert on public.job_events for insert to work_tracking_items with check(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action'='item_added');
create policy items_receipt_select on private.job_item_receipts for select to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=job_item_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy items_receipt_insert on private.job_item_receipts for insert to work_tracking_items  with check(exists(select 1 from public.business_members m where m.business_id=job_item_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy items_receipt_update on private.job_item_receipts for update to work_tracking_items using(exists(select 1 from public.business_members m where m.business_id=job_item_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=job_item_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function private.item_integer(v jsonb,field text,minimum integer,maximum integer,required boolean default false) returns integer
language plpgsql security invoker set search_path='' as $body$
declare n numeric;
begin
 if v is null or v='null'::jsonb then if required then raise exception using message='VALIDATION_ERROR',detail=field; end if; return null; end if;
 if jsonb_typeof(v)<>'number' then raise exception using message='VALIDATION_ERROR',detail=field; end if;
 n:=(v#>>'{}')::numeric;
 if n<>trunc(n) or n<minimum or n>maximum then raise exception using message='VALIDATION_ERROR',detail=field; end if;
 return n::integer;
end;$body$;
revoke all on function private.item_integer(jsonb,text,integer,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_items;
create function public.add_job_item(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare
 actor uuid:=private.request_actor_id();biz uuid;job uuid;op uuid;template uuid;item uuid;ver integer;state text;member_role text;
 r jsonb;hash text;receipt private.job_item_receipts%rowtype;reserved integer;res jsonb;purchase text;purchase_date date;save_template boolean;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED'; end if;
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','kind','service_template_id','save_template','name','description','note',
 'quantity_milli','unit','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 select m.role into member_role from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active;
 if member_role is null or not exists(select 1 from public.profiles p where p.id=actor) then raise exception using message='ACCESS_DENIED';end if;
 if p_request->>'kind' is null or p_request->>'kind' not in ('service','material') then raise exception using message='VALIDATION_ERROR',detail='kind';end if;
 if p_request ? 'save_template' and jsonb_typeof(p_request->'save_template')<>'boolean' then raise exception using message='VALIDATION_ERROR',detail='save_template';end if;
 save_template:=coalesce((p_request->>'save_template')::boolean,false);
 if p_request->'service_template_id' is not null and p_request->'service_template_id'<>'null'::jsonb then template:=private.receive_uuid(p_request->'service_template_id','service_template_id');end if;
 purchase:=private.receive_text(p_request->'purchased_on','purchased_on',10);
 if purchase is not null then
  begin
   if purchase !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid date';end if;
   purchase_date:=purchase::date;
   if to_char(purchase_date,'YYYY-MM-DD')<>purchase then raise exception 'Invalid date';end if;
  exception when others then raise exception using message='VALIDATION_ERROR',detail='purchased_on';end;
 end if;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'operation_key',op,'kind',p_request->>'kind','service_template_id',template,'save_template',save_template,
  'name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),'note',private.receive_text(p_request->'note','note',2000),
  'quantity_milli',private.item_integer(p_request->'quantity_milli','quantity_milli',1,1000000,true),'unit',private.receive_text(p_request->'unit','unit',40,true),
  'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'purchase_cost_cents',private.item_integer(p_request->'purchase_cost_cents','purchase_cost_cents',0,100000000),
  'supplied_by',private.receive_text(p_request->'supplied_by','supplied_by',20),'material_status',private.receive_text(p_request->'material_status','material_status',20),
  'store_name',private.receive_text(p_request->'store_name','store_name',200),'purchased_on',purchase,
  'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),
  'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000));
 if r->>'kind'='service' then
  if r->>'quantity_milli'<>'1000' or r->>'unit'<>'servicio' or r->>'purchase_cost_cents' is not null or r->>'supplied_by' is not null
    or r->>'material_status' is not null or r->>'store_name' is not null or purchase is not null then raise exception using message='VALIDATION_ERROR',detail='service';end if;
 else
  if template is not null or save_template or r->>'supplied_by' is null or r->>'supplied_by' not in ('workshop','customer')
    or r->>'material_status' is null or r->>'material_status' not in ('pending','acquired','used') then raise exception using message='VALIDATION_ERROR',detail='material';end if;
 end if;
 if save_template and (member_role<>'owner' or template is not null) then raise exception using message='ACCESS_DENIED';end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.job_item_receipts(business_id,actor_user_id,operation_key,request_hash,result) values(biz,actor,op,hash,'{}') on conflict do nothing;
 get diagnostics reserved=row_count;
 select * into receipt from private.job_item_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['item_id','job_id','job_version']) then raise exception 'Incomplete item receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 select j.version,j.status into ver,state from public.jobs j where j.business_id=biz and j.id=job for update;
 if ver is null then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 -- Serialize writes to this job, then revalidate access at the mutation boundary.
 if not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active)
   then raise exception using message='ACCESS_DENIED';end if;
 if state in ('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
 if (select count(*) from public.job_items i where i.business_id=biz and i.job_id=job)>=500 then raise exception using message='LIMIT_REACHED';end if;
 if template is not null and not exists(select 1 from public.service_templates t where t.business_id=biz and t.id=template) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if save_template then
  -- Per-business advisory transaction lock bounds catalog creation across different jobs.
  perform pg_advisory_xact_lock(hashtextextended(biz::text,8));
  if (select count(*) from public.service_templates t where t.business_id=biz)>=500 then raise exception using message='LIMIT_REACHED';end if;
  insert into public.service_templates(business_id,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by)
   values(biz,r->>'name',r->>'description',(r->>'unit_price_cents')::bigint,(r->>'warranty_months')::integer,r->>'warranty_coverage',r->>'warranty_exclusions',actor) returning id into template;
 end if;
 insert into public.job_items(business_id,job_id,kind,service_template_id,name,description,note,quantity_milli,unit,unit_price_cents,purchase_cost_cents,supplied_by,material_status,store_name,purchased_on,warranty_months,warranty_coverage,warranty_exclusions,created_by)
 values(biz,job,r->>'kind',template,r->>'name',r->>'description',r->>'note',(r->>'quantity_milli')::integer,r->>'unit',(r->>'unit_price_cents')::bigint,(r->>'purchase_cost_cents')::bigint,r->>'supplied_by',r->>'material_status',r->>'store_name',purchase_date,(r->>'warranty_months')::integer,r->>'warranty_coverage',r->>'warranty_exclusions',actor) returning id into item;
 update public.jobs set version=ver+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
 insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data)
  values(biz,job,'job_details_updated',actor,ver+1,jsonb_build_object('action','item_added','item_id',item,'kind',r->>'kind'));
 res:=jsonb_build_object('item_id',item,'job_id',job,'job_version',ver+1);
 update private.job_item_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.add_job_item(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.add_job_item(jsonb) to authenticated;
alter function public.add_job_item(jsonb) owner to work_tracking_items;
revoke create on schema public from work_tracking_items;
revoke work_tracking_items from postgres;
do $verify$
begin
 if has_function_privilege('anon','public.add_job_item(jsonb)','EXECUTE')
 or not has_function_privilege('authenticated','public.add_job_item(jsonb)','EXECUTE')
 or has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE')
 or has_any_column_privilege('authenticated','public.jobs','UPDATE')
 or has_table_privilege('authenticated','private.job_item_receipts','SELECT,INSERT,UPDATE,DELETE')
 or pg_has_role('postgres','work_tracking_items','SET')
 then raise exception 'Item boundary verification failed';end if;
end;$verify$;
$install8$;
 end if;

 -- Source 09_servicios_en_recepcion.sql; SHA256 0b86e5a4928f932d69b356ce532213b36b65e44f749e3e0429a583a08ef6cd64
 if not s9 then
  execute $install9$

set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$
declare f record;expected text;signature text;
begin
 if current_user<>'postgres' then raise exception 'Run as postgres; no changes applied.';end if;
 if to_regclass('public.job_items') is null or to_regprocedure('private.item_integer(jsonb,text,integer,integer,boolean)') is null then raise exception 'Install SQL08 first.';end if;
 if exists(select 1 from pg_attribute where attrelid='public.job_items'::regclass and attname='service_status' and not attisdropped)
 or to_regprocedure('private.receive_with_services(jsonb)') is not null then raise exception 'Requested services already exist; stop, never reinstall.';end if;
 for signature,expected in select * from (values
 ('public.receive_job(jsonb)','553e1b061a316f5a1f93ddbbc91afa24bd572469f4126930d0b1ef1205f8b971'),('public.add_job_item(jsonb)','e23d68ecf0bd58111d5c9d2f262acc896cde9b94a295c1cf1e5f4f511199a8be')) as checks(signature,expected) loop
  select p.* into f from pg_proc p where p.oid=to_regprocedure(signature);
  if not found or not f.prosecdef or encode(sha256(convert_to(replace(replace(f.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex')<>expected
   then raise exception 'Unexpected RPC %; stop, no changes applied.',signature;end if;
 end loop;
 if pg_get_userbyid((select proowner from pg_proc where oid='public.receive_job(jsonb)'::regprocedure))<>'work_tracking_receiver'
 or pg_get_userbyid((select proowner from pg_proc where oid='public.add_job_item(jsonb)'::regprocedure))<>'work_tracking_items'
 or pg_has_role('postgres','work_tracking_receiver','SET') or pg_has_role('postgres','work_tracking_items','SET')
 or not(select relrowsecurity from pg_class where oid='public.job_items'::regclass)
 or has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') then raise exception 'Unexpected ownership or item permissions';end if;
end;$preflight$;
alter table public.job_items add column service_status text;
-- Existing services were captured as performed by SQL08; preserve receipts and visits.
update public.job_items set service_status='performed' where kind='service';
alter table public.job_items add constraint job_items_service_status_check check(
 (kind='service' and service_status is not null and service_status in ('requested','performed')) or
 (kind='material' and service_status is null));
grant select on public.service_templates,public.job_items to work_tracking_receiver;
grant insert on public.job_items to work_tracking_receiver;
grant execute on function private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_receiver;
create policy reception_templates_read on public.service_templates for select to work_tracking_receiver using(
 exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)
 and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy reception_items_read on public.job_items for select to work_tracking_receiver using(
 exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)
 and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy reception_items_insert on public.job_items for insert to work_tracking_receiver with check(
 kind='service' and service_status='requested' and created_by=(select private.request_actor_id())
 and exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)
 and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create function private.receive_with_services(r jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $body$
declare base jsonb;services jsonb:='[]';entry jsonb;template uuid;
begin
 -- Legacy hash stays identical for absent or empty services.
 perform private.receive_object(r,array['business_id','operation_key','customer','vehicle','intake_reason','internal_note','estimated_duration_minutes','planned_delivery_date','requested_services'],'request');
 base:=private.receive_normalize(r-'requested_services');
 if not(r ? 'requested_services') then return base;end if;
 if jsonb_typeof(r->'requested_services')<>'array' then raise exception using message='VALIDATION_ERROR',detail='requested_services';end if;
 if jsonb_array_length(r->'requested_services')>20 then
  raise exception using message='VALIDATION_ERROR',detail='requested_services';end if;
 for entry in select value from jsonb_array_elements(r->'requested_services') loop
  perform private.receive_object(entry,array['service_template_id','name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions'],'requested_services');
  template:=null;
  if entry->'service_template_id' is not null and entry->'service_template_id'<>'null'::jsonb then template:=private.receive_uuid(entry->'service_template_id','requested_services');end if;
  services:=services||jsonb_build_array(jsonb_build_object('service_template_id',template,
   'name',private.receive_text(entry->'name','requested_services',200,true),'description',private.receive_text(entry->'description','requested_services',2000),
   'unit_price_cents',private.item_integer(entry->'unit_price_cents','requested_services',0,100000000),
   'warranty_months',private.item_integer(entry->'warranty_months','requested_services',0,120),
   'warranty_coverage',private.receive_text(entry->'warranty_coverage','requested_services',2000),
   'warranty_exclusions',private.receive_text(entry->'warranty_exclusions','requested_services',2000)));
 end loop;
 if jsonb_array_length(services)=0 then return base;end if;
 return base||jsonb_build_object('requested_services',services);
end;$body$;
revoke all on function private.receive_with_services(jsonb) from public,anon,authenticated,service_role;
grant execute on function private.receive_with_services(jsonb) to work_tracking_receiver;
grant work_tracking_receiver,work_tracking_items to postgres;
do $patch$
declare definition text;old text;new text;
begin
 definition:=pg_get_functiondef('public.receive_job(jsonb)'::regprocedure);
 definition:=replace(definition,'job uuid;','job uuid; requested_service jsonb; requested_service_id uuid; requested_service_ids jsonb:=''[]'';');
 definition:=replace(definition,'r := private.receive_normalize(p_request);','r := private.receive_with_services(p_request);');
 old:='  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data)';
 new:=$fragment$
  for requested_service in select value from pg_catalog.jsonb_array_elements(coalesce(r->'requested_services','[]'::jsonb)) loop
    if requested_service->>'service_template_id' is not null and not exists(select 1 from public.service_templates t
      where t.business_id=biz and t.id=(requested_service->>'service_template_id')::uuid) then
      raise exception using message='REFERENCE_UNAVAILABLE',detail='requested_services';end if;
    insert into public.job_items(business_id,job_id,kind,service_status,service_template_id,name,description,quantity_milli,unit,
      unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by)
      values(biz,job,'service','requested',(requested_service->>'service_template_id')::uuid,requested_service->>'name',requested_service->>'description',1000,'servicio',
      (requested_service->>'unit_price_cents')::bigint,(requested_service->>'warranty_months')::integer,requested_service->>'warranty_coverage',requested_service->>'warranty_exclusions',actor)
      returning id into requested_service_id;
    requested_service_ids:=requested_service_ids||pg_catalog.jsonb_build_array(requested_service_id);
  end loop;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data)$fragment$;
 if strpos(definition,old)=0 then raise exception 'Missing reception event insertion';end if;
 definition:=replace(definition,old,new);
 old:='  update private.operation_receipts set result=v_result where id=receipt;';
 new:=$fragment$
  if pg_catalog.jsonb_array_length(requested_service_ids)>0 then
    v_result:=v_result||pg_catalog.jsonb_build_object('requested_service_ids',requested_service_ids);
  end if;
  update private.operation_receipts set result=v_result where id=receipt;$fragment$;
 if strpos(definition,old)=0 then raise exception 'Missing receipt finalization';end if;
 definition:=replace(definition,old,new);execute definition;
 -- Preserve SQL08 call shape; post-reception services are performed, materials have no service state.
 definition:=pg_get_functiondef('public.add_job_item(jsonb)'::regprocedure);
 old:='insert into public.job_items(business_id,job_id,kind,service_template_id';
 new:='insert into public.job_items(business_id,job_id,kind,service_status,service_template_id';
 if strpos(definition,old)=0 then raise exception 'Missing item insertion';end if;
 definition:=replace(definition,old,new);
 old:='values(biz,job,r->>''kind'',template,r->>''name''';
 new:='values(biz,job,r->>''kind'',case when r->>''kind''=''service'' then ''performed'' else null end,template,r->>''name''';
 if strpos(definition,old)=0 then raise exception 'Missing item values';end if;
 definition:=replace(definition,old,new);execute definition;
end;$patch$;
revoke work_tracking_receiver,work_tracking_items from postgres;
do $verify$
begin
 if has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.receive_job(jsonb)','EXECUTE')
 or not has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE')
 or not has_function_privilege('authenticated','public.add_job_item(jsonb)','EXECUTE')
 or pg_has_role('postgres','work_tracking_receiver','SET') or pg_has_role('postgres','work_tracking_items','SET') then raise exception 'Reception services boundary failed';end if;
end;$verify$;
$install9$;
 end if;

 -- Source 10_editar_realizar_servicios.sql; SHA256 2046418bcc2a32f8c53ee357ba9b854325c4cd0b248352986e76a827f7b89abd
 if not s10 then
  execute $install10$

set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('private.receive_with_services(jsonb)') is null then raise exception 'Install SQL09 first';end if;
 if to_regprocedure('public.edit_job_service(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_service_editor') then raise exception 'Service editor already exists; never reinstall';end if;
 if has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.job_items','UPDATE') then raise exception 'Unexpected direct writes';end if;
 foreach t in array array['public.profiles','public.business_members','public.jobs','public.job_items','public.job_events'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) then raise exception 'Missing protected prerequisite %',t;end if;
 end loop;
end;$preflight$;
alter table public.job_items add column item_version integer not null default 1 check(item_version>0);
create role work_tracking_service_editor nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_service_editor to postgres;
grant usage on schema public,private to work_tracking_service_editor;
grant create on schema public to work_tracking_service_editor;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_service_editor;
grant select on public.profiles,public.business_members,public.jobs,public.job_items to work_tracking_service_editor;
grant update(name,description,note,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,service_status,item_version) on public.job_items to work_tracking_service_editor;
grant update(version,updated_at,updated_by) on public.jobs to work_tracking_service_editor;
grant select,insert on public.job_events to work_tracking_service_editor;
create table private.service_edit_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(business_id,actor_user_id,operation_key));
revoke all on private.service_edit_receipts from public,anon,authenticated,service_role;
alter table private.service_edit_receipts enable row level security;
grant select,insert on private.service_edit_receipts to work_tracking_service_editor;
grant update(result) on private.service_edit_receipts to work_tracking_service_editor;
create policy service_editor_profile on public.profiles for select to work_tracking_service_editor using(id=(select private.request_actor_id()));
create policy service_editor_member on public.business_members for select to work_tracking_service_editor using(user_id=(select private.request_actor_id()) and is_active);
create policy service_editor_read on public.jobs for select to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy service_editor_update on public.jobs for update to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy service_editor_read on public.job_items for select to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='service');
create policy service_editor_update on public.job_items for update to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='service') with check(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='service');
create policy service_editor_event_read on public.job_events for select to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy service_editor_event on public.job_events for insert to work_tracking_service_editor with check(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action'='service_updated');
create policy service_editor_select on private.service_edit_receipts for select to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=service_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy service_editor_insert on private.service_edit_receipts for insert to work_tracking_service_editor with check(exists(select 1 from public.business_members m where m.business_id=service_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy service_editor_update on private.service_edit_receipts for update to work_tracking_service_editor using(exists(select 1 from public.business_members m where m.business_id=service_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=service_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.edit_job_service(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;item uuid;op uuid;r jsonb;hash text;reserved integer;
 receipt private.service_edit_receipts%rowtype;current_item public.job_items%rowtype;ver integer;state text;expected integer;changed boolean;res jsonb;before_data jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','job_id','item_id','operation_key','expected_item_version','name','description','note','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions','service_status'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');item:=private.receive_uuid(p_request->'item_id','item_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 expected:=private.item_integer(p_request->'expected_item_version','expected_item_version',1,2147483646,true);
 state:=private.receive_text(p_request->'service_status','service_status',20,true);
 if state not in ('requested','performed') then raise exception using message='VALIDATION_ERROR';end if;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'item_id',item,'operation_key',op,'expected_item_version',expected,'service_status',state,
 'name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),'note',private.receive_text(p_request->'note','note',2000),
 'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),
 'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000));
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.service_edit_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.service_edit_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['item_id','job_id','job_version','item_version','service_status','changed']) then raise exception 'Incomplete service receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 select j.version,j.status into ver,state from public.jobs j where j.business_id=biz and j.id=job for update;
 if ver is null then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 if state in ('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
 select * into current_item from public.job_items where business_id=biz and job_id=job and id=item and kind='service' for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if current_item.item_version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 if current_item.service_status='performed' and r->>'service_status'='requested' then raise exception using message='INVALID_TRANSITION';end if;
 before_data:=jsonb_build_object('name',current_item.name,'description',current_item.description,'note',current_item.note,'unit_price_cents',current_item.unit_price_cents,
 'warranty_months',current_item.warranty_months,'warranty_coverage',current_item.warranty_coverage,'warranty_exclusions',current_item.warranty_exclusions,'service_status',current_item.service_status);
 changed:=before_data is distinct from (r-array['business_id','job_id','item_id','operation_key','expected_item_version']);
 if changed then
  if (select count(*) from public.job_events e where e.business_id=biz and e.job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
  update public.job_items set name=r->>'name',description=r->>'description',note=r->>'note',unit_price_cents=(r->>'unit_price_cents')::bigint,
   warranty_months=(r->>'warranty_months')::integer,warranty_coverage=r->>'warranty_coverage',warranty_exclusions=r->>'warranty_exclusions',
   service_status=r->>'service_status',item_version=expected+1 where business_id=biz and job_id=job and id=item;
  update public.jobs set version=ver+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data) values(biz,job,'job_details_updated',actor,ver+1,
   jsonb_build_object('action','service_updated','item_id',item,'kind','service','before',before_data,'after',r-array['business_id','job_id','item_id','operation_key','expected_item_version']));
 end if;
 res:=jsonb_build_object('item_id',item,'job_id',job,'job_version',ver+case when changed then 1 else 0 end,'item_version',expected+case when changed then 1 else 0 end,'service_status',r->>'service_status','changed',changed);
 update private.service_edit_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.edit_job_service(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.edit_job_service(jsonb) to authenticated;
alter function public.edit_job_service(jsonb) owner to work_tracking_service_editor;
revoke create on schema public from work_tracking_service_editor;
revoke work_tracking_service_editor from postgres;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.job_items','UPDATE') or has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') or not has_function_privilege('authenticated','public.edit_job_service(jsonb)','EXECUTE')
 or has_table_privilege('authenticated','private.service_edit_receipts','SELECT,INSERT,UPDATE,DELETE') or pg_has_role('postgres','work_tracking_service_editor','SET') then raise exception 'Service editor boundary failed';end if;
end;$verify$;
$install10$;
 end if;

end;$bundle$;
commit;
notify pgrst,'reload schema';
select true as services_and_materials_ready,true as reception_services_ready,
 has_function_privilege('authenticated','public.edit_job_service(jsonb)','EXECUTE') as service_edit_ready,
 has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') as anonymous_edit,
 has_any_column_privilege('authenticated','public.job_items','UPDATE') as direct_item_update;
