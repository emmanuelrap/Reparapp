-- SQL16: edit an existing material, preserving identity. Requires SQL10.
-- Contract: docs/job-items-contract.md. Run entire file once as postgres.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.edit_job_service(jsonb)') is null then raise exception 'Install SQL10 first';end if;
 if to_regprocedure('public.edit_job_material(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_material_editor') then raise exception 'Material editor already exists; never reinstall';end if;
 if has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.job_items','UPDATE') then raise exception 'Unexpected direct writes';end if;
 foreach t in array array['public.profiles','public.business_members','public.jobs','public.job_items','public.job_events'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) then raise exception 'Missing protected prerequisite %',t;end if;
 end loop;
end;$preflight$;
create role work_tracking_material_editor nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_material_editor to postgres;
grant usage on schema public,private to work_tracking_material_editor;
grant create on schema public to work_tracking_material_editor;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_material_editor;
grant select on public.profiles,public.business_members,public.jobs,public.job_items to work_tracking_material_editor;
grant update(name,description,note,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,quantity_milli,unit,purchase_cost_cents,supplied_by,material_status,store_name,purchased_on,item_version) on public.job_items to work_tracking_material_editor;
grant update(version,updated_at,updated_by) on public.jobs to work_tracking_material_editor;
grant select,insert on public.job_events to work_tracking_material_editor;
create table private.material_edit_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(business_id,actor_user_id,operation_key));
revoke all on private.material_edit_receipts from public,anon,authenticated,service_role;
alter table private.material_edit_receipts enable row level security;
grant select,insert on private.material_edit_receipts to work_tracking_material_editor;
grant update(result) on private.material_edit_receipts to work_tracking_material_editor;
create policy material_editor_profile on public.profiles for select to work_tracking_material_editor using(id=(select private.request_actor_id()));
create policy material_editor_member on public.business_members for select to work_tracking_material_editor using(user_id=(select private.request_actor_id()) and is_active);
create policy material_editor_read on public.jobs for select to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy material_editor_update on public.jobs for update to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy material_editor_read on public.job_items for select to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='material');
create policy material_editor_update on public.job_items for update to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='material') with check(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and kind='material');
create policy material_editor_event_read on public.job_events for select to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy material_editor_event on public.job_events for insert to work_tracking_material_editor with check(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action'='material_updated');
create policy material_editor_select on private.material_edit_receipts for select to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=material_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy material_editor_insert on private.material_edit_receipts for insert to work_tracking_material_editor with check(exists(select 1 from public.business_members m where m.business_id=material_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy material_editor_update on private.material_edit_receipts for update to work_tracking_material_editor using(exists(select 1 from public.business_members m where m.business_id=material_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=material_edit_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.edit_job_material(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;item uuid;op uuid;r jsonb;hash text;reserved integer;
 receipt private.material_edit_receipts%rowtype;current_item public.job_items%rowtype;ver integer;state text;expected integer;changed boolean;res jsonb;before_data jsonb;purchase text;purchase_date date;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','job_id','item_id','operation_key','expected_item_version','name','description','note','quantity_milli','unit','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');item:=private.receive_uuid(p_request->'item_id','item_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 expected:=private.item_integer(p_request->'expected_item_version','expected_item_version',1,2147483646,true);
 purchase:=private.receive_text(p_request->'purchased_on','purchased_on',10);
 if purchase is not null then
  begin
   if purchase !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid date';end if;
   purchase_date:=purchase::date;
   if to_char(purchase_date,'YYYY-MM-DD')<>purchase then raise exception 'Invalid date';end if;
  exception when others then raise exception using message='VALIDATION_ERROR',detail='purchased_on';end;
 end if;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'item_id',item,'operation_key',op,'expected_item_version',expected,
 'name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),'note',private.receive_text(p_request->'note','note',2000),
 'quantity_milli',private.item_integer(p_request->'quantity_milli','quantity_milli',1,1000000,true),'unit',private.receive_text(p_request->'unit','unit',40,true),
 'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'purchase_cost_cents',private.item_integer(p_request->'purchase_cost_cents','purchase_cost_cents',0,100000000),
 'supplied_by',private.receive_text(p_request->'supplied_by','supplied_by',20,true),'material_status',private.receive_text(p_request->'material_status','material_status',20,true),
 'store_name',private.receive_text(p_request->'store_name','store_name',200),'purchased_on',purchase,
 'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000));
 if r->>'supplied_by' not in ('workshop','customer') then raise exception using message='VALIDATION_ERROR',detail='supplied_by';end if;
 if r->>'material_status' not in ('pending','acquired','used') then raise exception using message='VALIDATION_ERROR',detail='material_status';end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.material_edit_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.material_edit_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['item_id','job_id','job_version','item_version','material_status','changed','snapshot']) then raise exception 'Incomplete material receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 select j.version,j.status into ver,state from public.jobs j where j.business_id=biz and j.id=job for update;
 if ver is null then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 if state in ('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
 select * into current_item from public.job_items where business_id=biz and job_id=job and id=item and kind='material' for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if current_item.item_version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 before_data:=jsonb_build_object('name',current_item.name,'description',current_item.description,'note',current_item.note,'quantity_milli',current_item.quantity_milli,'unit',current_item.unit,
 'unit_price_cents',current_item.unit_price_cents,'purchase_cost_cents',current_item.purchase_cost_cents,'supplied_by',current_item.supplied_by,'material_status',current_item.material_status,
 'store_name',current_item.store_name,'purchased_on',current_item.purchased_on,'warranty_months',current_item.warranty_months,'warranty_coverage',current_item.warranty_coverage,'warranty_exclusions',current_item.warranty_exclusions);
 changed:=before_data is distinct from (r-array['business_id','job_id','item_id','operation_key','expected_item_version']);
 if changed then
  if (select count(*) from public.job_events e where e.business_id=biz and e.job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
  update public.job_items set name=r->>'name',description=r->>'description',note=r->>'note',quantity_milli=(r->>'quantity_milli')::integer,unit=r->>'unit',
   unit_price_cents=(r->>'unit_price_cents')::bigint,purchase_cost_cents=(r->>'purchase_cost_cents')::bigint,supplied_by=r->>'supplied_by',material_status=r->>'material_status',
   store_name=r->>'store_name',purchased_on=(r->>'purchased_on')::date,warranty_months=(r->>'warranty_months')::integer,warranty_coverage=r->>'warranty_coverage',warranty_exclusions=r->>'warranty_exclusions',
   item_version=expected+1 where business_id=biz and job_id=job and id=item;
  update public.jobs set version=ver+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data) values(biz,job,'job_details_updated',actor,ver+1,
   jsonb_build_object('action','material_updated','item_id',item,'kind','material','before',before_data,'after',r-array['business_id','job_id','item_id','operation_key','expected_item_version']));
 end if;
 res:=jsonb_build_object('item_id',item,'job_id',job,'job_version',ver+case when changed then 1 else 0 end,'item_version',expected+case when changed then 1 else 0 end,'material_status',r->>'material_status','changed',changed,
  'snapshot',r-array['business_id','job_id','item_id','operation_key','expected_item_version']);
 update private.material_edit_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.edit_job_material(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.edit_job_material(jsonb) to authenticated;
alter function public.edit_job_material(jsonb) owner to work_tracking_material_editor;
revoke create on schema public from work_tracking_material_editor;
revoke work_tracking_material_editor from postgres;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.job_items','UPDATE') or has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.edit_job_material(jsonb)','EXECUTE') or not has_function_privilege('authenticated','public.edit_job_material(jsonb)','EXECUTE')
 or has_table_privilege('authenticated','private.material_edit_receipts','SELECT,INSERT,UPDATE,DELETE') or pg_has_role('postgres','work_tracking_material_editor','SET') then raise exception 'Material editor boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.edit_job_material(jsonb)','EXECUTE') as authenticated_edit_material,
 has_function_privilege('anon','public.edit_job_material(jsonb)','EXECUTE') as anon_edit_material,
 has_any_column_privilege('authenticated','public.job_items','UPDATE') as direct_item_update;
