-- SQL18: shops and reusable parts. Requires SQL17. Run once, entire file, as postgres.
-- No seed, Auth permissions, deletion or replacement of earlier RPCs.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.write_service_catalog(jsonb)') is null then raise exception 'Install SQL17 first';end if;
 if to_regclass('public.supply_templates') is not null or exists(select 1 from pg_roles where rolname='work_tracking_supply') then raise exception 'Supply catalog already exists; never reinstall';end if;
end;$preflight$;
create table public.supply_templates(
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 kind text not null check(kind in ('store','material')),name text not null check(length(name) between 1 and 200),description text check(length(description)<=2000),
 unit text check(length(unit) between 1 and 40),unit_price_cents bigint check(unit_price_cents between 0 and 100000000),purchase_cost_cents bigint check(purchase_cost_cents between 0 and 100000000),
 warranty_months integer check(warranty_months between 0 and 120),warranty_coverage text check(length(warranty_coverage)<=2000),warranty_exclusions text check(length(warranty_exclusions)<=2000),
 store_id uuid,phone text check(length(phone)<=40),address text check(length(address)<=500),
 is_archived boolean not null default false,catalog_version integer not null default 1 check(catalog_version>0),
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),updated_at timestamptz not null default now(),updated_by uuid not null references auth.users(id),
 unique(business_id,id),foreign key(business_id,store_id) references public.supply_templates(business_id,id),
 check((kind='store' and unit is null and unit_price_cents is null and purchase_cost_cents is null and warranty_months is null and warranty_coverage is null and warranty_exclusions is null and store_id is null) or (kind='material' and unit is not null and phone is null and address is null))
);
create index supply_templates_business_kind on public.supply_templates(business_id,kind,name,id);
alter table public.supply_templates enable row level security;
revoke all on public.supply_templates from public,anon,authenticated,service_role;
create role work_tracking_supply nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_supply to postgres;
grant usage on schema public,private to work_tracking_supply;
grant create on schema public,private to work_tracking_supply;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_supply;
grant select on public.profiles,public.business_members,public.supply_templates to work_tracking_supply;
grant insert on public.supply_templates to work_tracking_supply;
grant update(unit,purchase_cost_cents,store_id,phone,address,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,is_archived,catalog_version,updated_at,updated_by) on public.supply_templates to work_tracking_supply;
create table private.supply_catalog_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(business_id,actor_user_id,operation_key));
create table private.supply_catalog_events(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,template_id uuid not null,actor_user_id uuid not null references auth.users(id),
 action text not null check(action in ('create','update','archive','restore')),catalog_version integer not null check(catalog_version>0),
 before_data jsonb,after_data jsonb not null,occurred_at timestamptz not null default now(),
 foreign key(business_id,template_id) references public.supply_templates(business_id,id),unique(business_id,template_id,catalog_version));
revoke all on private.supply_catalog_receipts,private.supply_catalog_events from public,anon,authenticated,service_role;
alter table private.supply_catalog_receipts enable row level security;alter table private.supply_catalog_events enable row level security;
grant select,insert on private.supply_catalog_receipts to work_tracking_supply;grant update(result) on private.supply_catalog_receipts to work_tracking_supply;
grant insert on private.supply_catalog_events to work_tracking_supply;
create policy supply_profile on public.profiles for select to work_tracking_supply using(id=(select private.request_actor_id()));
create policy supply_member on public.business_members for select to work_tracking_supply using(user_id=(select private.request_actor_id()) and is_active);
create policy supply_read on public.supply_templates for select to work_tracking_supply using(exists(select 1 from public.business_members m where m.business_id=supply_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy supply_insert on public.supply_templates for insert to work_tracking_supply with check(exists(select 1 from public.business_members m where m.business_id=supply_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and created_by=(select private.request_actor_id()) and updated_by=(select private.request_actor_id()));
create policy supply_update on public.supply_templates for update to work_tracking_supply using(exists(select 1 from public.business_members m where m.business_id=supply_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=supply_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy supply_receipt_select on private.supply_catalog_receipts for select to work_tracking_supply using(exists(select 1 from public.business_members m where m.business_id=supply_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy supply_receipt_insert on private.supply_catalog_receipts for insert to work_tracking_supply with check(exists(select 1 from public.business_members m where m.business_id=supply_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy supply_receipt_update on private.supply_catalog_receipts for update to work_tracking_supply using(exists(select 1 from public.business_members m where m.business_id=supply_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=supply_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy supply_audit_insert on private.supply_catalog_events for insert to work_tracking_supply with check(exists(select 1 from public.business_members m where m.business_id=supply_catalog_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.read_supply_catalog(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;member_role text;items jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 select role into member_role from public.business_members where business_id=biz and user_id=actor and is_active;
 if member_role is null or not exists(select 1 from public.profiles where id=actor) then raise exception using message='ACCESS_DENIED';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.name,t.id),'[]') into items from (select * from public.supply_templates where business_id=biz order by name,id limit 1001) t;
 if jsonb_array_length(items)>1000 then raise exception using message='LIMIT_REACHED';end if;
 return jsonb_build_object('business_id',biz,'role',member_role,'items',items);
end;$body$;

create function public.write_supply_catalog(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();kind text;biz uuid;op uuid;target uuid;expected integer;action text;r jsonb;hash text;reserved integer;
 receipt private.supply_catalog_receipts%rowtype;row public.supply_templates%rowtype;before_data jsonb;after_data jsonb;changed boolean;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 action:=private.receive_text(p_request->'action','action',10,true);
 kind:=private.receive_text(p_request->'kind','kind',20,true);if kind not in ('store','material') then raise exception using message='VALIDATION_ERROR',detail='kind';end if;
 if action not in ('create','update','archive','restore') then raise exception using message='VALIDATION_ERROR',detail='action';end if;
 perform private.receive_object(p_request,case when action in ('create','update') then array['business_id','operation_key','action','kind','template_id','expected_version','name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions','unit','purchase_cost_cents','store_id','phone','address'] else array['business_id','operation_key','action','kind','template_id','expected_version'] end,'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if action='create' then
  if p_request->>'template_id' is not null or p_request->>'expected_version' is not null then raise exception using message='VALIDATION_ERROR',detail='request';end if;
 else target:=private.receive_uuid(p_request->'template_id','template_id');expected:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,true);end if;
 r:=jsonb_build_object('business_id',biz,'operation_key',op,'action',action,'kind',kind,'template_id',target,'expected_version',expected);
 if action in ('create','update') then
  if not(p_request ?& array['name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions','unit','purchase_cost_cents','store_id','phone','address']) then raise exception using message='VALIDATION_ERROR',detail='request';end if;
  r:=r||jsonb_build_object('name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),
   'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),
   'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000),
   'unit',private.receive_text(p_request->'unit','unit',40,kind='material'),'purchase_cost_cents',private.item_integer(p_request->'purchase_cost_cents','purchase_cost_cents',0,100000000),
   'store_id',case when p_request->>'store_id' is null then null else private.receive_uuid(p_request->'store_id','store_id') end,
   'phone',private.receive_text(p_request->'phone','phone',40),'address',private.receive_text(p_request->'address','address',500));
  if kind='store' and (r->>'unit' is not null or r->>'unit_price_cents' is not null or r->>'purchase_cost_cents' is not null or r->>'warranty_months' is not null or r->>'warranty_coverage' is not null or r->>'warranty_exclusions' is not null or r->>'store_id' is not null) or kind='material' and (r->>'phone' is not null or r->>'address' is not null) then raise exception using message='VALIDATION_ERROR',detail='request';end if;
 end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.supply_catalog_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.supply_catalog_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['entry','changed']) then raise exception 'Incomplete catalog receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 -- Serialize both catalogs, including default-shop selection and archival.
 perform pg_advisory_xact_lock(hashtextextended(biz::text,18));
 if not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if action in ('create','update') and r->>'store_id' is not null then
  if not exists(select 1 from public.supply_templates t where t.business_id=biz and t.id=(r->>'store_id')::uuid and t.kind='store' and
   (not t.is_archived or (action='update' and exists(select 1 from public.supply_templates existing where existing.business_id=biz and existing.id=target and existing.kind=kind and existing.store_id=t.id)))) then raise exception using message='REFERENCE_UNAVAILABLE',detail='store_id';end if;
 end if;
 if action='create' then
  if (select count(*) from public.supply_templates where business_id=biz and supply_templates.kind=kind)>=500 then raise exception using message='LIMIT_REACHED';end if;
  insert into public.supply_templates(business_id,kind,unit,purchase_cost_cents,store_id,phone,address,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by,updated_by)
   values(biz,kind,r->>'unit',(r->>'purchase_cost_cents')::bigint,(r->>'store_id')::uuid,r->>'phone',r->>'address',r->>'name',r->>'description',(r->>'unit_price_cents')::bigint,(r->>'warranty_months')::integer,r->>'warranty_coverage',r->>'warranty_exclusions',actor,actor) returning * into row;
  changed:=true;before_data:=null;target:=row.id;
 else
  select * into row from public.supply_templates where business_id=biz and id=target and supply_templates.kind=kind for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if row.catalog_version<>expected then raise exception using message='VERSION_CONFLICT';end if;
  before_data:=to_jsonb(row);
  if action='update' then
   changed:=jsonb_build_object('unit',row.unit,'purchase_cost_cents',row.purchase_cost_cents,'store_id',row.store_id,'phone',row.phone,'address',row.address,'name',row.name,'description',row.description,'unit_price_cents',row.unit_price_cents,'warranty_months',row.warranty_months,'warranty_coverage',row.warranty_coverage,'warranty_exclusions',row.warranty_exclusions) is distinct from (r-array['business_id','operation_key','action','kind','template_id','expected_version']);
   if changed then update public.supply_templates set unit=r->>'unit',purchase_cost_cents=(r->>'purchase_cost_cents')::bigint,store_id=(r->>'store_id')::uuid,phone=r->>'phone',address=r->>'address',name=r->>'name',description=r->>'description',unit_price_cents=(r->>'unit_price_cents')::bigint,warranty_months=(r->>'warranty_months')::integer,warranty_coverage=r->>'warranty_coverage',warranty_exclusions=r->>'warranty_exclusions',catalog_version=catalog_version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into row;end if;
  else
   changed:=row.is_archived is distinct from (action='archive');
   if changed then update public.supply_templates set is_archived=(action='archive'),catalog_version=catalog_version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into row;end if;
  end if;
 end if;
 after_data:=to_jsonb(row);
 if changed then insert into private.supply_catalog_events(business_id,template_id,actor_user_id,action,catalog_version,before_data,after_data) values(biz,target,actor,action,row.catalog_version,before_data,after_data);end if;
 res:=jsonb_build_object('entry',after_data,'changed',changed);
 update private.supply_catalog_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.read_supply_catalog(jsonb),public.write_supply_catalog(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_supply_catalog(jsonb),public.write_supply_catalog(jsonb) to authenticated;
alter function public.read_supply_catalog(jsonb) owner to work_tracking_supply;
alter function public.write_supply_catalog(jsonb) owner to work_tracking_supply;
revoke create on schema public,private from work_tracking_supply;revoke work_tracking_supply from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.write_supply_catalog(jsonb)','EXECUTE') or has_function_privilege('anon','public.write_supply_catalog(jsonb)','EXECUTE')
 or has_function_privilege('anon','public.read_supply_catalog(jsonb)','EXECUTE') or has_any_column_privilege('authenticated','public.supply_templates','UPDATE')
 or has_table_privilege('authenticated','public.supply_templates','INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','private.supply_catalog_receipts','SELECT,INSERT,UPDATE,DELETE')
 or pg_has_role('postgres','work_tracking_supply','SET') then raise exception 'Catalog boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.write_supply_catalog(jsonb)','EXECUTE') as authenticated_catalog_write,
 has_function_privilege('anon','public.write_supply_catalog(jsonb)','EXECUTE') as anon_catalog_write,
 has_table_privilege('authenticated','public.supply_templates','INSERT,UPDATE,DELETE') as direct_catalog_write;
