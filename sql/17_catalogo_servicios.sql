-- SQL17: service catalog maintenance. Requires SQL08. Run once, entire file, as postgres.
-- No seed, Auth permissions, deletion or replacement of earlier RPCs.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.add_job_item(jsonb)') is null or to_regprocedure('private.request_actor_id()') is null then raise exception 'Install SQL08 first';end if;
 if exists(select 1 from pg_roles where rolname='work_tracking_catalog') or to_regprocedure('public.write_service_catalog(jsonb)') is not null
 or exists(select 1 from information_schema.columns where table_schema='public' and table_name='service_templates' and column_name in ('is_archived','catalog_version','updated_at','updated_by')) then raise exception 'Catalog objects already exist; never reinstall';end if;
 if has_table_privilege('authenticated','public.service_templates','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.service_templates','UPDATE') then raise exception 'Unexpected direct catalog writes';end if;
 if not(select relrowsecurity from pg_class where oid='public.service_templates'::regclass) then raise exception 'Missing protected catalog';end if;
end;$preflight$;
alter table public.service_templates add column is_archived boolean not null default false,
 add column catalog_version integer not null default 1 check(catalog_version>0),add column updated_at timestamptz,add column updated_by uuid references auth.users(id);
update public.service_templates set updated_at=created_at,updated_by=created_by;
alter table public.service_templates alter column updated_at set not null,alter column updated_at set default now();
create policy catalog_active_only on public.service_templates as restrictive for select to authenticated using(not is_archived);
create role work_tracking_catalog nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_catalog to postgres;
grant usage on schema public,private to work_tracking_catalog;
grant create on schema public,private to work_tracking_catalog;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_catalog;
grant select on public.profiles,public.business_members,public.service_templates to work_tracking_catalog;
grant insert on public.service_templates to work_tracking_catalog;
grant update(name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,is_archived,catalog_version,updated_at,updated_by) on public.service_templates to work_tracking_catalog;
create table private.service_catalog_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(business_id,actor_user_id,operation_key));
create table private.service_catalog_events(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,template_id uuid not null,actor_user_id uuid not null references auth.users(id),
 action text not null check(action in ('create','update','archive','restore')),catalog_version integer not null check(catalog_version>0),
 before_data jsonb,after_data jsonb not null,occurred_at timestamptz not null default now(),
 foreign key(business_id,template_id) references public.service_templates(business_id,id),unique(business_id,template_id,catalog_version));
revoke all on private.service_catalog_receipts,private.service_catalog_events from public,anon,authenticated,service_role;
alter table private.service_catalog_receipts enable row level security;alter table private.service_catalog_events enable row level security;
grant select,insert on private.service_catalog_receipts to work_tracking_catalog;grant update(result) on private.service_catalog_receipts to work_tracking_catalog;
grant insert on private.service_catalog_events to work_tracking_catalog;
create policy catalog_profile on public.profiles for select to work_tracking_catalog using(id=(select private.request_actor_id()));
create policy catalog_member on public.business_members for select to work_tracking_catalog using(user_id=(select private.request_actor_id()) and is_active);
create policy catalog_read on public.service_templates for select to work_tracking_catalog using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy catalog_insert on public.service_templates for insert to work_tracking_catalog with check(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and created_by=(select private.request_actor_id()) and updated_by=(select private.request_actor_id()));
create policy catalog_update on public.service_templates for update to work_tracking_catalog using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy catalog_receipt_select on private.service_catalog_receipts for select to work_tracking_catalog using(exists(select 1 from public.business_members m where m.business_id=service_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy catalog_receipt_insert on private.service_catalog_receipts for insert to work_tracking_catalog with check(exists(select 1 from public.business_members m where m.business_id=service_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy catalog_receipt_update on private.service_catalog_receipts for update to work_tracking_catalog using(exists(select 1 from public.business_members m where m.business_id=service_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=service_catalog_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy catalog_audit_insert on private.service_catalog_events for insert to work_tracking_catalog with check(exists(select 1 from public.business_members m where m.business_id=service_catalog_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

-- Keep unchanged archived links on historical lines. Block only new selections.
create function private.check_active_service_template() returns trigger language plpgsql security definer set search_path='' as $body$
declare archived boolean;
begin
 if new.service_template_id is null then return new;end if;
 if tg_op='UPDATE' and new.business_id=old.business_id and new.service_template_id is not distinct from old.service_template_id then return new;end if;
 -- Share catalog mutation ordering without granting operators UPDATE row locks.
 perform pg_advisory_xact_lock(hashtextextended(new.business_id::text,8));
 select t.is_archived into archived from public.service_templates t where t.business_id=new.business_id and t.id=new.service_template_id;
 if archived is distinct from false then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 return new;
end;$body$;
revoke all on function private.check_active_service_template() from public,anon,authenticated,service_role;
alter function private.check_active_service_template() owner to work_tracking_catalog;
create trigger job_items_active_template before insert or update of service_template_id,business_id on public.job_items for each row execute function private.check_active_service_template();

create function public.read_service_catalog(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;member_role text;items jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 select role into member_role from public.business_members where business_id=biz and user_id=actor and is_active;
 if member_role is null or not exists(select 1 from public.profiles where id=actor) then raise exception using message='ACCESS_DENIED';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.name,t.id),'[]') into items from (select * from public.service_templates where business_id=biz order by name,id limit 501) t;
 if jsonb_array_length(items)>500 then raise exception using message='LIMIT_REACHED';end if;
 return jsonb_build_object('business_id',biz,'role',member_role,'items',items);
end;$body$;

create function public.write_service_catalog(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;target uuid;expected integer;action text;r jsonb;hash text;reserved integer;
 receipt private.service_catalog_receipts%rowtype;row public.service_templates%rowtype;before_data jsonb;after_data jsonb;changed boolean;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 action:=private.receive_text(p_request->'action','action',10,true);
 if action not in ('create','update','archive','restore') then raise exception using message='VALIDATION_ERROR',detail='action';end if;
 perform private.receive_object(p_request,case when action in ('create','update') then array['business_id','operation_key','action','template_id','expected_version','name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions'] else array['business_id','operation_key','action','template_id','expected_version'] end,'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if action='create' then
  if p_request->>'template_id' is not null or p_request->>'expected_version' is not null then raise exception using message='VALIDATION_ERROR',detail='request';end if;
 else target:=private.receive_uuid(p_request->'template_id','template_id');expected:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,true);end if;
 r:=jsonb_build_object('business_id',biz,'operation_key',op,'action',action,'template_id',target,'expected_version',expected);
 if action in ('create','update') then
  if not(p_request ?& array['name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions']) then raise exception using message='VALIDATION_ERROR',detail='request';end if;
  r:=r||jsonb_build_object('name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),
   'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),
   'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000));
 end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.service_catalog_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.service_catalog_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['entry','changed']) then raise exception 'Incomplete catalog receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 -- Same lock as add_job_item(save_template): bound total across all creation paths.
 perform pg_advisory_xact_lock(hashtextextended(biz::text,8));
 if not exists(select 1 from public.business_members where business_id=biz and user_id=actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if action='create' then
  if (select count(*) from public.service_templates where business_id=biz)>=500 then raise exception using message='LIMIT_REACHED';end if;
  insert into public.service_templates(business_id,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by,updated_by)
   values(biz,r->>'name',r->>'description',(r->>'unit_price_cents')::bigint,(r->>'warranty_months')::integer,r->>'warranty_coverage',r->>'warranty_exclusions',actor,actor) returning * into row;
  changed:=true;before_data:=null;target:=row.id;
 else
  select * into row from public.service_templates where business_id=biz and id=target for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if row.catalog_version<>expected then raise exception using message='VERSION_CONFLICT';end if;
  before_data:=to_jsonb(row);
  if action='update' then
   changed:=jsonb_build_object('name',row.name,'description',row.description,'unit_price_cents',row.unit_price_cents,'warranty_months',row.warranty_months,'warranty_coverage',row.warranty_coverage,'warranty_exclusions',row.warranty_exclusions) is distinct from (r-array['business_id','operation_key','action','template_id','expected_version']);
   if changed then update public.service_templates set name=r->>'name',description=r->>'description',unit_price_cents=(r->>'unit_price_cents')::bigint,warranty_months=(r->>'warranty_months')::integer,warranty_coverage=r->>'warranty_coverage',warranty_exclusions=r->>'warranty_exclusions',catalog_version=catalog_version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into row;end if;
  else
   changed:=row.is_archived is distinct from (action='archive');
   if changed then update public.service_templates set is_archived=(action='archive'),catalog_version=catalog_version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into row;end if;
  end if;
 end if;
 after_data:=to_jsonb(row);
 if changed then insert into private.service_catalog_events(business_id,template_id,actor_user_id,action,catalog_version,before_data,after_data) values(biz,target,actor,action,row.catalog_version,before_data,after_data);end if;
 res:=jsonb_build_object('entry',after_data,'changed',changed);
 update private.service_catalog_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.read_service_catalog(jsonb),public.write_service_catalog(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_service_catalog(jsonb),public.write_service_catalog(jsonb) to authenticated;
alter function public.read_service_catalog(jsonb) owner to work_tracking_catalog;
alter function public.write_service_catalog(jsonb) owner to work_tracking_catalog;
revoke create on schema public,private from work_tracking_catalog;revoke work_tracking_catalog from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.write_service_catalog(jsonb)','EXECUTE') or has_function_privilege('anon','public.write_service_catalog(jsonb)','EXECUTE')
 or has_function_privilege('anon','public.read_service_catalog(jsonb)','EXECUTE') or has_any_column_privilege('authenticated','public.service_templates','UPDATE')
 or has_table_privilege('authenticated','public.service_templates','INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','private.service_catalog_receipts','SELECT,INSERT,UPDATE,DELETE')
 or pg_has_role('postgres','work_tracking_catalog','SET') then raise exception 'Catalog boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.write_service_catalog(jsonb)','EXECUTE') as authenticated_catalog_write,
 has_function_privilege('anon','public.write_service_catalog(jsonb)','EXECUTE') as anon_catalog_write,
 has_table_privilege('authenticated','public.service_templates','INSERT,UPDATE,DELETE') as direct_catalog_write;
