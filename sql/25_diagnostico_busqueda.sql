-- SQL25: job diagnosis/details and server-side job search. Run complete as postgres.
-- Requires SQL11. Does not replace earlier functions or grant direct client writes.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.update_job_followup(jsonb)') is null then raise exception 'Run as postgres after SQL11';end if;
 if to_regprocedure('public.update_job_details(jsonb)') is not null or to_regprocedure('public.search_workshop_jobs(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_details') then raise exception 'SQL25 already exists or is partial; do not reinstall';end if;
 if not (select bool_and(relrowsecurity) from pg_class where oid in ('public.jobs'::regclass,'public.profiles'::regclass,'public.business_members'::regclass,'public.job_events'::regclass,'private.operation_receipts'::regclass)) then raise exception 'Protected prerequisites required';end if;
 if has_any_column_privilege('authenticated','public.jobs','UPDATE') then raise exception 'Unexpected direct job writes';end if;
end;$preflight$;
create role work_tracking_details nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_details to postgres;
grant usage on schema public,private to work_tracking_details;
grant create on schema public to work_tracking_details;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_details;
grant select on public.profiles,public.business_members,public.jobs,public.job_events,private.operation_receipts to work_tracking_details;
grant update(intake_reason,diagnosis,internal_note,version,updated_at,updated_by) on public.jobs to work_tracking_details;
grant insert on public.job_events,private.operation_receipts to work_tracking_details;
grant update(result) on private.operation_receipts to work_tracking_details;
create policy details_profile on public.profiles for select to work_tracking_details using(id=(select private.request_actor_id()));
create policy details_member on public.business_members for select to work_tracking_details using(user_id=(select private.request_actor_id()) and is_active);
do $policies$ declare t text;begin
 foreach t in array array['jobs','job_events'] loop
 execute format('create policy details_read on public.%I for select to work_tracking_details using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())))',t,t);
 end loop;
end;$policies$;
create policy details_update on public.jobs for update to work_tracking_details using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(updated_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy details_event on public.job_events for insert to work_tracking_details with check(actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action'='details_updated' and exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy details_receipt on private.operation_receipts for all to work_tracking_details using(actor_user_id=(select private.request_actor_id()) and operation_type='update_job_details' and exists(select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(actor_user_id=(select private.request_actor_id()) and operation_type='update_job_details' and exists(select 1 from public.business_members m where m.business_id=operation_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create function public.update_job_details(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;op uuid;expected integer;reason text;changes jsonb;normalized jsonb:='{}';before_data jsonb:='{}';key text;value text;r jsonb;hash text;receipt private.operation_receipts;reserved integer;j public.jobs;res jsonb;changed boolean;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','expected_version','changes','reason'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 expected:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,true);
 reason:=private.receive_text(p_request->'reason','reason',1000);
 changes:=p_request->'changes';perform private.receive_object(changes,array['intake_reason','diagnosis','internal_note'],'changes');
 if changes='{}'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
 for key in select jsonb_object_keys(changes) loop
  value:=private.receive_text(changes->key,key,case when key='intake_reason' then 2000 else 4000 end,key='intake_reason');
  normalized:=normalized||jsonb_build_object(key,value);
 end loop;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'operation_key',op,'expected_version',expected,'changes',normalized,'reason',reason);hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.operation_receipts(business_id,actor_user_id,operation_type,operation_key,request_hash,result) values(biz,actor,'update_job_details',op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.operation_receipts where business_id=biz and actor_user_id=actor and operation_type='update_job_details' and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['job_id','job_version','changed','changes']) then raise exception 'Incomplete receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 select * into j from public.jobs where business_id=biz and id=job for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if j.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 if j.status in ('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
 for key in select jsonb_object_keys(normalized) loop
  before_data:=before_data||jsonb_build_object(key,to_jsonb(j)->key);
  if key in ('intake_reason','diagnosis') and to_jsonb(j)->key<>'null'::jsonb and to_jsonb(j)->key is distinct from normalized->key and reason is null then raise exception using message='REASON_REQUIRED';end if;
 end loop;
 changed:=before_data is distinct from normalized;
 if changed then
  if (select count(*) from public.job_events where business_id=biz and job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
  update public.jobs set intake_reason=case when normalized ? 'intake_reason' then normalized->>'intake_reason' else intake_reason end,diagnosis=case when normalized ? 'diagnosis' then normalized->>'diagnosis' else diagnosis end,internal_note=case when normalized ? 'internal_note' then normalized->>'internal_note' else internal_note end,version=version+1,updated_at=now(),updated_by=actor where id=job and business_id=biz returning * into j;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,reason,data) values(biz,job,'job_details_updated',actor,j.version,reason,jsonb_build_object('action','details_updated','before',before_data,'after',normalized));
 end if;
 res:=jsonb_build_object('job_id',job,'job_version',j.version,'changed',changed,'changes',normalized);
 update private.operation_receipts set result=res where id=receipt.id;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$fn$;
revoke all on function public.update_job_details(jsonb) from public,anon,service_role;
grant execute on function public.update_job_details(jsonb) to authenticated;
alter function public.update_job_details(jsonb) owner to work_tracking_details;
revoke create on schema public from work_tracking_details;
revoke work_tracking_details from postgres;
-- Caller RLS remains the authority. Literal search across joined records, before pagination.
create function public.search_workshop_jobs(p_request jsonb) returns jsonb language plpgsql stable security invoker set search_path='' as $search$
declare biz uuid;term text;pattern text;state text;cursor_date timestamptz;cursor_id uuid;rows jsonb;
begin
 if auth.uid() is null then raise exception using message='AUTH_REQUIRED';end if;
 if jsonb_typeof(p_request)<>'object' or exists(select 1 from jsonb_object_keys(p_request) k where k not in ('business_id','term','status','cursor')) then raise exception using message='VALIDATION_ERROR';end if;
 biz:=(p_request->>'business_id')::uuid;term:=btrim(p_request->>'term');state:=p_request->>'status';
 if biz is null or term is null or char_length(term)>200 or jsonb_typeof(p_request->'term')<>'string' or (state is not null and state not in ('new','in_progress','blocked','completed','delivered','cancelled')) then raise exception using message='VALIDATION_ERROR';end if;
 if not exists(select 1 from public.profiles where id=auth.uid()) or not exists(select 1 from public.business_members where business_id=biz and user_id=auth.uid() and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if p_request->'cursor' is not null and p_request->'cursor'<>'null'::jsonb then
  if jsonb_typeof(p_request->'cursor')<>'object' or not(p_request->'cursor' ?& array['created_at','id']) or exists(select 1 from jsonb_object_keys(p_request->'cursor') k where k not in ('created_at','id')) then raise exception using message='VALIDATION_ERROR';end if;
  cursor_date:=(p_request->'cursor'->>'created_at')::timestamptz;cursor_id:=(p_request->'cursor'->>'id')::uuid;
  if cursor_date is null or not isfinite(cursor_date) or cursor_id is null then raise exception using message='VALIDATION_ERROR';end if;
 end if;
 pattern:='%'||replace(replace(replace(term,'!','!!'),'%','!%'),'_','!_')||'%';
 select coalesce(jsonb_agg(result order by created_at desc,id desc),'[]') into rows from (
  select j.id,j.created_at,to_jsonb(j)||jsonb_build_object('customer',to_jsonb(c),'vehicle_detail',jsonb_build_object('business_id',l.business_id,'job_id',l.job_id,'vehicle',to_jsonb(v))) as result
  from public.jobs j join public.customers c on c.business_id=j.business_id and c.id=j.customer_id join public.job_vehicle_details l on l.business_id=j.business_id and l.job_id=j.id join public.vehicles v on v.business_id=l.business_id and v.id=l.vehicle_id
  where j.business_id=biz and (state is null or j.status=state) and (cursor_id is null or (j.created_at,j.id)<(cursor_date,cursor_id))
   and (term='' or c.name ilike pattern escape '!' or v.description ilike pattern escape '!' or v.plate ilike pattern escape '!')
  order by j.created_at desc,j.id desc limit 21
 ) matches;
 return rows;
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';
end;$search$;
revoke all on function public.search_workshop_jobs(jsonb) from public,anon,service_role;
grant execute on function public.search_workshop_jobs(jsonb) to authenticated;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.jobs','UPDATE') or has_function_privilege('anon','public.update_job_details(jsonb)','EXECUTE') or has_function_privilege('anon','public.search_workshop_jobs(jsonb)','EXECUTE') or pg_has_role('postgres','work_tracking_details','SET') then raise exception 'SQL25 boundary failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
select true as job_details_ready,true as job_search_ready,false as direct_job_update;
