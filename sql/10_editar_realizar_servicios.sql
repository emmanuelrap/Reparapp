-- SQL10: edit an existing service, preserving identity. Requires SQL09.
-- Contract: docs/job-items-contract.md. Run entire file once as postgres.
begin;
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
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.edit_job_service(jsonb)','EXECUTE') as authenticated_edit_service,
 has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') as anon_edit_service,
 has_any_column_privilege('authenticated','public.job_items','UPDATE') as direct_item_update;
