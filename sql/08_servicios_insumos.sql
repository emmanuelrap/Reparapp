-- Incremental: install after 00 + 04 + 05 + 06 + 07. Run entire file once as postgres.
-- Contract: docs/job-items-contract.md. No seed, Auth mutation, direct writes or payments.
begin;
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
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.add_job_item(jsonb)','EXECUTE') as authenticated_add_item,
 has_function_privilege('anon','public.add_job_item(jsonb)','EXECUTE') as anon_add_item,
 has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') as direct_item_write;
