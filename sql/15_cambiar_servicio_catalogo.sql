-- SQL15: choose a catalog template while editing the same service. Requires SQL10.
-- Run this entire file as postgres; no data seed or direct client writes.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.edit_job_service(jsonb)') is null then raise exception 'Install SQL10 first';end if;
 if (select pg_get_userbyid(proowner) from pg_proc where oid='public.edit_job_service(jsonb)'::regprocedure)<>'work_tracking_service_editor'
 or not (select prosecdef from pg_proc where oid='public.edit_job_service(jsonb)'::regprocedure)
 or (select proconfig from pg_proc where oid='public.edit_job_service(jsonb)'::regprocedure) is distinct from array['search_path=""']::text[]
 then raise exception 'Unexpected editor boundary';end if;
 if exists(select 1 from pg_policy where polname='service_editor_catalog_read' and polrelid='public.service_templates'::regclass) then raise exception 'SQL15 already installed; never reinstall';end if;
 -- Refuse to overwrite an independently modified RPC. Normalize Windows newlines only.
 if (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc where oid='public.edit_job_service(jsonb)'::regprocedure)<>'2527eb503589da77e7142cae6a41d1cd4c30e50766cc522d43f52f8a88fef292' then raise exception 'SQL10 editor changed; review before upgrading';end if;
 if has_any_column_privilege('authenticated','public.job_items','UPDATE') or has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') then raise exception 'Unexpected client privileges';end if;
end;$preflight$;
grant work_tracking_service_editor to postgres;
grant select on public.service_templates to work_tracking_service_editor;
grant update(service_template_id) on public.job_items to work_tracking_service_editor;
create policy service_editor_catalog_read on public.service_templates for select to work_tracking_service_editor
 using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)
 and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create or replace function public.edit_job_service(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;item uuid;op uuid;r jsonb;hash text;reserved integer;
 receipt private.service_edit_receipts%rowtype;current_item public.job_items%rowtype;ver integer;state text;expected integer;changed boolean;res jsonb;before_data jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','job_id','item_id','operation_key','expected_item_version','name','description','note','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions','service_status','service_template_id'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');item:=private.receive_uuid(p_request->'item_id','item_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 expected:=private.item_integer(p_request->'expected_item_version','expected_item_version',1,2147483646,true);
 state:=private.receive_text(p_request->'service_status','service_status',20,true);
 if state not in ('requested','performed') then raise exception using message='VALIDATION_ERROR';end if;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'item_id',item,'operation_key',op,'expected_item_version',expected,'service_status',state,
 'name',private.receive_text(p_request->'name','name',200,true),'description',private.receive_text(p_request->'description','description',2000),'note',private.receive_text(p_request->'note','note',2000),
 'unit_price_cents',private.item_integer(p_request->'unit_price_cents','unit_price_cents',0,100000000),'warranty_months',private.item_integer(p_request->'warranty_months','warranty_months',0,120),
 'warranty_coverage',private.receive_text(p_request->'warranty_coverage','warranty_coverage',2000),'warranty_exclusions',private.receive_text(p_request->'warranty_exclusions','warranty_exclusions',2000));
 -- Optional key preserves hashes and replay for SQL10 requests already pending.
 if p_request ? 'service_template_id' then
  r:=r || jsonb_build_object('service_template_id',case when p_request->'service_template_id'='null'::jsonb then null else private.receive_uuid(p_request->'service_template_id','service_template_id') end);
 end if;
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
 if r ? 'service_template_id' then
  if r->>'service_template_id' is not null and not exists(select 1 from public.service_templates t where t.business_id=biz and t.id=(r->>'service_template_id')::uuid) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  before_data:=before_data || jsonb_build_object('service_template_id',current_item.service_template_id);
 end if;
 changed:=before_data is distinct from (r-array['business_id','job_id','item_id','operation_key','expected_item_version']);
 if changed then
  if (select count(*) from public.job_events e where e.business_id=biz and e.job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
  update public.job_items set name=r->>'name',description=r->>'description',note=r->>'note',unit_price_cents=(r->>'unit_price_cents')::bigint,
   warranty_months=(r->>'warranty_months')::integer,warranty_coverage=r->>'warranty_coverage',warranty_exclusions=r->>'warranty_exclusions',
   service_template_id=case when r ? 'service_template_id' then (r->>'service_template_id')::uuid else current_item.service_template_id end,
   service_status=r->>'service_status',item_version=expected+1 where business_id=biz and job_id=job and id=item;
  update public.jobs set version=ver+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data) values(biz,job,'job_details_updated',actor,ver+1,
   jsonb_build_object('action','service_updated','item_id',item,'kind','service','before',before_data,'after',r-array['business_id','job_id','item_id','operation_key','expected_item_version']));
 end if;
 res:=jsonb_build_object('item_id',item,'job_id',job,'job_version',ver+case when changed then 1 else 0 end,'item_version',expected+case when changed then 1 else 0 end,'service_status',r->>'service_status','changed',changed);
 if r ? 'service_template_id' then res:=res || jsonb_build_object('service_template_id',r->'service_template_id');end if;
 update private.service_edit_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.edit_job_service(jsonb) from public,anon,service_role;
grant execute on function public.edit_job_service(jsonb) to authenticated;
revoke work_tracking_service_editor from postgres;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.job_items','UPDATE') or has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE')
 or not has_function_privilege('authenticated','public.edit_job_service(jsonb)','EXECUTE')
 or pg_has_role('postgres','work_tracking_service_editor','SET') then raise exception 'SQL15 boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.edit_job_service(jsonb)','EXECUTE') as authenticated_edit_service,
 has_column_privilege('work_tracking_service_editor','public.job_items','service_template_id','UPDATE') as editor_catalog_link,
 has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') as anon_edit_service,
 has_any_column_privilege('authenticated','public.job_items','UPDATE') as direct_item_update;
