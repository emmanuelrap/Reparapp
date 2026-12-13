-- Optional requested services in reception after SQL08. Run whole file once as postgres.
-- Contracts: docs/first-slice-contract.md and docs/job-items-contract.md.
begin;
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
commit;
notify pgrst,'reload schema';
select true as requested_services_ready,
 has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE') as authenticated_receive,
 has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') as direct_item_write;
