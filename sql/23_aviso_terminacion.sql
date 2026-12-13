-- SQL23: completion suggestions persisted from job events, never outgoing messages.
-- Install complete once after SQL22; old events are recovered explicitly on read.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.prepare_customer_message(jsonb)') is null then raise exception 'Install SQL22 first';end if;
 if to_regclass('private.completion_notices') is not null or exists(select 1 from pg_roles where rolname='work_tracking_completion') then raise exception 'Completion notices already installed; never reinstall';end if;
end;$preflight$;
create table private.completion_notices(
 event_id uuid primary key references public.job_events(id),business_id uuid not null,job_id uuid not null,
 job_version integer not null check(job_version>0),created_by uuid not null references auth.users(id),created_at timestamptz not null,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),snapshot_mode text not null check(snapshot_mode in ('at_completion','recovered')),
 handling text check(handling in ('used','dismissed')),handled_by uuid references auth.users(id),handled_at timestamptz,handling_key uuid,
 foreign key(business_id,job_id) references public.jobs(business_id,id),unique(business_id,job_id,job_version),unique(business_id,handled_by,handling_key),
 check((handling is null and handled_by is null and handled_at is null and handling_key is null) or (handling is not null and handled_by is not null and handled_at is not null and handling_key is not null))
);
create index completion_notices_job on private.completion_notices(business_id,job_id,job_version desc);
create role work_tracking_completion nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_completion to postgres;grant usage,create on schema public,private to work_tracking_completion;
grant execute on function private.request_actor_id(),private.message_scope(uuid,uuid),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text) to work_tracking_completion;
grant select on public.profiles,public.business_members,public.businesses,public.jobs,public.job_events,public.job_vehicle_details,public.customers,public.vehicles,private.business_settings,private.completion_notices to work_tracking_completion;
grant insert on private.completion_notices to work_tracking_completion;
grant update(handling,handled_by,handled_at,handling_key) on private.completion_notices to work_tracking_completion;
create policy completion_profile on public.profiles for select to work_tracking_completion using(id=(select private.request_actor_id()));
create policy completion_member on public.business_members for select to work_tracking_completion using(user_id=(select private.request_actor_id()) and is_active);
create policy completion_business on public.businesses for select to work_tracking_completion using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active));
do $policies$ declare t text;begin
 foreach t in array array['jobs','job_events','job_vehicle_details','customers','vehicles'] loop
  execute format('create policy completion_read on public.%I for select to work_tracking_completion using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
end;$policies$;
create policy completion_settings_read on private.business_settings for select to work_tracking_completion using(exists(select 1 from public.business_members m where m.business_id=business_settings.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
alter table private.completion_notices enable row level security;revoke all on private.completion_notices from public,anon,authenticated,service_role;
create policy completion_notice_read on private.completion_notices for select to work_tracking_completion using(exists(select 1 from public.business_members m where m.business_id=completion_notices.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy completion_notice_insert on private.completion_notices for insert to work_tracking_completion with check(exists(select 1 from public.business_members m where m.business_id=completion_notices.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy completion_notice_update on private.completion_notices for update to work_tracking_completion using(exists(select 1 from public.business_members m where m.business_id=completion_notices.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(handled_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=completion_notices.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));

create function private.completion_snapshot(biz uuid,job uuid) returns jsonb language plpgsql security invoker set search_path='' as $body$
declare r jsonb;begin
 perform private.message_scope(biz,job);
 select jsonb_build_object('customer_name',c.name,'phone',c.phone,'vehicle_description',v.description,'workshop_name',b.name,'settings',coalesce(s.fields,jsonb_build_object('contact_phone',null,'address',null,'signature',null,'template_received',null,'template_progress',null,'template_blocked',null,'template_completed',null,'include_summary_default',false))) into r
 from public.jobs j join public.customers c on c.business_id=j.business_id and c.id=j.customer_id
 join public.job_vehicle_details d on d.business_id=j.business_id and d.job_id=j.id
 join public.vehicles v on v.business_id=d.business_id and v.id=d.vehicle_id
 join public.businesses b on b.id=j.business_id left join private.business_settings s on s.business_id=j.business_id
 where j.business_id=biz and j.id=job;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;return r;
end;$body$;
create function private.capture_completion_notice(source public.job_events,mode text) returns void language plpgsql security invoker set search_path='' as $body$
begin
 if mode not in ('at_completion','recovered') or source.event_type<>'job_details_updated' or source.data->>'action'<>'status_changed' or source.data->'after'->>'status'<>'completed' or source.data->'before'->>'status'='completed' then raise exception using message='VALIDATION_ERROR';end if;
 perform pg_advisory_xact_lock(hashtextextended(source.id::text,24));
 if exists(select 1 from private.completion_notices where event_id=source.id) then return;end if;
 insert into private.completion_notices(event_id,business_id,job_id,job_version,created_by,created_at,snapshot,snapshot_mode)
 values(source.id,source.business_id,source.job_id,source.job_version,source.actor_user_id,source.occurred_at,private.completion_snapshot(source.business_id,source.job_id),mode);
end;$body$;
create function private.on_job_completion_notice() returns trigger language plpgsql security definer set search_path='' as $body$
begin
 -- Only suggestion preparation may fail independently. The job event remains the durable source.
 begin perform private.capture_completion_notice(new,'at_completion');
 exception when others then raise warning 'Completion suggestion pending; recover from job event';end;
 return new;
end;$body$;
revoke all on function private.completion_snapshot(uuid,uuid),private.capture_completion_notice(public.job_events,text),private.on_job_completion_notice() from public,anon,authenticated,service_role;
grant execute on function private.completion_snapshot(uuid,uuid),private.capture_completion_notice(public.job_events,text) to work_tracking_completion;
alter function private.on_job_completion_notice() owner to work_tracking_completion;
create trigger job_completion_notice after insert on public.job_events for each row when(new.event_type='job_details_updated' and new.data->>'action'='status_changed' and new.data->'after'->>'status'='completed' and new.data->'before'->>'status'<>'completed') execute function private.on_job_completion_notice();
create function private.completion_entry(p_notice private.completion_notices) returns jsonb language sql immutable security invoker set search_path='' as $body$
 select jsonb_build_object('event_id',p_notice.event_id,'business_id',p_notice.business_id,'job_id',p_notice.job_id,'job_version',p_notice.job_version,'created_by',p_notice.created_by,'created_at',p_notice.created_at,'snapshot',p_notice.snapshot,'snapshot_mode',p_notice.snapshot_mode,'handling',p_notice.handling,'handled_by',p_notice.handled_by,'handled_at',p_notice.handled_at);
$body$;
revoke all on function private.completion_entry(private.completion_notices) from public,anon,authenticated,service_role;grant execute on function private.completion_entry(private.completion_notices) to work_tracking_completion;
create function public.read_completion_notice(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;source public.job_events%rowtype;row private.completion_notices%rowtype;begin
 perform private.receive_object(p_request,array['business_id','job_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.message_scope(biz,job);
 if not exists(select 1 from public.jobs where business_id=biz and id=job and status='completed') then return jsonb_build_object('entry',null);end if;
 select * into source from public.job_events where business_id=biz and job_id=job and event_type='job_details_updated' and data->>'action'='status_changed' and data->'after'->>'status'='completed' and data->'before'->>'status'<>'completed' order by job_version desc limit 1;
 if not found then return jsonb_build_object('entry',null);end if;
 perform private.capture_completion_notice(source,'recovered');
 select * into row from private.completion_notices where event_id=source.id;return jsonb_build_object('entry',private.completion_entry(row));
end;$body$;
create function public.handle_completion_notice(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;event uuid;op uuid;handling text;row private.completion_notices%rowtype;latest uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id','event_id','operation_key','handling'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');event:=private.receive_uuid(p_request->'event_id','event_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.message_scope(biz,job);handling:=p_request->>'handling';
 if jsonb_typeof(p_request->'handling') is distinct from 'string' or handling not in ('used','dismissed') then raise exception using message='VALIDATION_ERROR';end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,25));
 if exists(select 1 from private.completion_notices where business_id=biz and handled_by=actor and handling_key=op and event_id<>event) then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 select * into row from private.completion_notices where business_id=biz and job_id=job and event_id=event for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if row.handling is not null then
  if row.handled_by=actor and row.handling_key=op and row.handling=handling then return jsonb_build_object('ok',true,'replayed',true,'data',private.completion_entry(row));end if;
  raise exception using message='NOTICE_HANDLED';
 end if;
 if not exists(select 1 from public.jobs where business_id=biz and id=job and status='completed') then raise exception using message='NOTICE_STALE';end if;
 select id into latest from public.job_events where business_id=biz and job_id=job and event_type='job_details_updated' and data->>'action'='status_changed' and data->'after'->>'status'='completed' and data->'before'->>'status'<>'completed' order by job_version desc limit 1;
 if latest is distinct from event then raise exception using message='NOTICE_STALE';end if;
 update private.completion_notices set handling=handling,handled_by=actor,handled_at=clock_timestamp(),handling_key=op where event_id=event returning * into row;
 return jsonb_build_object('ok',true,'replayed',false,'data',private.completion_entry(row));
end;$body$;
alter function public.read_completion_notice(jsonb) owner to work_tracking_completion;alter function public.handle_completion_notice(jsonb) owner to work_tracking_completion;
revoke all on function public.read_completion_notice(jsonb),public.handle_completion_notice(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_completion_notice(jsonb),public.handle_completion_notice(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_completion;revoke work_tracking_completion from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.read_completion_notice(jsonb)','EXECUTE') or has_function_privilege('anon','public.handle_completion_notice(jsonb)','EXECUTE') or has_table_privilege('authenticated','private.completion_notices','SELECT') or has_any_column_privilege('work_tracking_completion','public.jobs','UPDATE') or pg_has_role('postgres','work_tracking_completion','SET') then raise exception 'Completion boundary failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
