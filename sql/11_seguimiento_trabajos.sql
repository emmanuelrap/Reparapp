-- SQL11: state and manual delivery estimate. Requires SQL10. Run whole file as postgres.
-- Contract: docs/job-followup-contract.md. Never disables RLS or rewrites existing RPCs.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.edit_job_service(jsonb)') is null then raise exception 'Install SQL10 first';end if;
 if to_regprocedure('public.update_job_followup(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_followup_writer') or exists(select 1 from pg_attribute where attrelid='public.jobs'::regclass and attname='delivered_on' and not attisdropped) then raise exception 'Followup already exists or is partial; never reinstall';end if;
 foreach t in array array['public.profiles','public.business_members','public.businesses','public.jobs','public.job_events'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) then raise exception 'Missing protected prerequisite %',t;end if;
 end loop;
 if has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.jobs','UPDATE') then raise exception 'Unexpected direct job writes';end if;
end;$preflight$;
alter table public.jobs add column delivered_on date check(delivered_on is null or (status='delivered' and delivered_on between date '0001-01-01' and date '9999-12-31'));
create role work_tracking_followup_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_followup_writer to postgres;
grant usage on schema public,private to work_tracking_followup_writer;
grant create on schema public to work_tracking_followup_writer;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_followup_writer;
grant select on public.profiles,public.business_members,public.businesses,public.jobs,public.job_events to work_tracking_followup_writer;
grant update(status,planned_delivery_date,delivered_on,version,updated_at,updated_by) on public.jobs to work_tracking_followup_writer;
grant insert on public.job_events to work_tracking_followup_writer;
create table private.followup_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(business_id,actor_user_id,operation_key));
revoke all on private.followup_receipts from public,anon,authenticated,service_role;
alter table private.followup_receipts enable row level security;
grant select,insert on private.followup_receipts to work_tracking_followup_writer;
grant update(result) on private.followup_receipts to work_tracking_followup_writer;
create policy followup_profile on public.profiles for select to work_tracking_followup_writer using(id=(select private.request_actor_id()));
create policy followup_member on public.business_members for select to work_tracking_followup_writer using(user_id=(select private.request_actor_id()) and is_active);
create policy followup_read on public.businesses for select to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy followup_read on public.jobs for select to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy followup_read on public.job_events for select to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy followup_update on public.jobs for update to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy followup_event on public.job_events for insert to work_tracking_followup_writer with check(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action' in ('status_changed','estimate_changed'));
create policy followup_select on private.followup_receipts for select to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=followup_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy followup_insert on private.followup_receipts for insert to work_tracking_followup_writer with check(exists(select 1 from public.business_members m where m.business_id=followup_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy followup_update on private.followup_receipts for update to work_tracking_followup_writer using(exists(select 1 from public.business_members m where m.business_id=followup_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=followup_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.update_job_followup(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;op uuid;action text;state text;reason text;expected integer;
 r jsonb;hash text;reserved integer;receipt private.followup_receipts%rowtype;j public.jobs%rowtype;
 planned date;delivered date;raw_date text;received date;today date;tz text;changed boolean;before_data jsonb;after_data jsonb;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 action:=private.receive_text(p_request->'action','action',20,true);
 if action='set_estimate' then
  perform private.receive_object(p_request,array['business_id','job_id','operation_key','expected_job_version','action','planned_delivery_date'],'request');
  if not(p_request ? 'planned_delivery_date') then raise exception using message='VALIDATION_ERROR';end if;
 elsif action='change_status' then
  perform private.receive_object(p_request,array['business_id','job_id','operation_key','expected_job_version','action','status','reason','delivered_on'],'request');
 else raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 expected:=private.item_integer(p_request->'expected_job_version','expected_job_version',1,2147483646,true);
 r:=jsonb_build_object('business_id',biz,'job_id',job,'operation_key',op,'expected_job_version',expected,'action',action);
 raw_date:=private.receive_text(p_request->case when action='set_estimate' then 'planned_delivery_date' else 'delivered_on' end,'date',10);
 if raw_date is null and coalesce(p_request->case when action='set_estimate' then 'planned_delivery_date' else 'delivered_on' end,'null'::jsonb)<>'null'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
 if raw_date is not null then
  if raw_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception using message='VALIDATION_ERROR';end if;
  begin
   delivered:=raw_date::date;
   if delivered<date '0001-01-01' or delivered>date '9999-12-31' or to_char(delivered,'YYYY-MM-DD')<>raw_date then raise exception using message='VALIDATION_ERROR';end if;
  exception when invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';end;
 end if;
 if action='set_estimate' then planned:=delivered;delivered:=null;r:=r||jsonb_build_object('planned_delivery_date',planned);
 else
  state:=private.receive_text(p_request->'status','status',20,true);reason:=private.receive_text(p_request->'reason','reason',2000);
  if state not in ('new','in_progress','blocked','completed','delivered','cancelled') or ((state='delivered')<>(delivered is not null)) then raise exception using message='VALIDATION_ERROR';end if;
  r:=r||jsonb_build_object('status',state,'reason',reason,'delivered_on',delivered);
 end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.followup_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.followup_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then
  if not(receipt.result ?& array['job_id','job_version','changed','status','planned_delivery_date','delivered_on']) then raise exception 'Incomplete followup receipt';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);
 end if;
 select * into j from public.jobs where business_id=biz and id=job for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 if j.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 select timezone into tz from public.businesses where id=biz;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then raise exception using message='VALIDATION_ERROR';end if;
 today:=(now() at time zone tz)::date;received:=(j.created_at at time zone tz)::date;
 before_data:=jsonb_build_object('status',j.status,'planned_delivery_date',j.planned_delivery_date,'delivered_on',j.delivered_on);
 if action='set_estimate' then
  if j.status in ('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
  if planned<received then raise exception using message='VALIDATION_ERROR';end if;
  state:=j.status;delivered:=j.delivered_on;
 else
  if j.status<>state and not(case j.status when 'new' then state in ('in_progress','blocked','cancelled') when 'in_progress' then state in ('blocked','completed','cancelled') when 'blocked' then state in ('in_progress','cancelled') when 'completed' then state in ('delivered','in_progress','cancelled') when 'cancelled' then state='new' else false end) then raise exception using message='INVALID_TRANSITION';end if;
  if j.status<>state and (state in ('blocked','cancelled') or (j.status='completed' and state='in_progress') or (j.status='cancelled' and state='new')) and reason is null then raise exception using message='VALIDATION_ERROR';end if;
  if delivered<received or delivered>today then raise exception using message='VALIDATION_ERROR';end if;
  if j.status='delivered' and delivered is distinct from j.delivered_on then raise exception using message='INVALID_TRANSITION';end if;
  planned:=j.planned_delivery_date;
 end if;
 after_data:=jsonb_build_object('status',state,'planned_delivery_date',planned,'delivered_on',delivered);
 changed:=before_data is distinct from after_data;
 if changed then
  if (select count(*) from public.job_events where business_id=biz and job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
  update public.jobs set status=state,planned_delivery_date=planned,delivered_on=delivered,version=expected+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
  insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,reason,data) values(biz,job,'job_details_updated',actor,expected+1,reason,jsonb_build_object('action',case when action='set_estimate' then 'estimate_changed' else 'status_changed' end,'before',before_data,'after',after_data));
 end if;
 res:=jsonb_build_object('job_id',job,'job_version',expected+case when changed then 1 else 0 end,'changed',changed,'status',state,'planned_delivery_date',planned,'delivered_on',delivered);
 update private.followup_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.update_job_followup(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.update_job_followup(jsonb) to authenticated;
alter function public.update_job_followup(jsonb) owner to work_tracking_followup_writer;
revoke create on schema public from work_tracking_followup_writer;
revoke work_tracking_followup_writer from postgres;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.jobs','UPDATE') or has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE') or has_function_privilege('anon','public.update_job_followup(jsonb)','EXECUTE') or not has_function_privilege('authenticated','public.update_job_followup(jsonb)','EXECUTE') or has_table_privilege('authenticated','private.followup_receipts','SELECT,INSERT,UPDATE,DELETE') or pg_has_role('postgres','work_tracking_followup_writer','SET') then raise exception 'Followup boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.update_job_followup(jsonb)','EXECUTE') as authenticated_followup,
 has_function_privilege('anon','public.update_job_followup(jsonb)','EXECUTE') as anon_followup,
 has_any_column_privilege('authenticated','public.jobs','UPDATE') as direct_job_update;
