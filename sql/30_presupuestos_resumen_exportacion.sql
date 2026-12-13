-- SQL30. Run complete once as postgres after SQL29. No provider, Auth or Storage changes.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regclass('private.warranty_claims') is null or to_regprocedure('public.read_attention_inbox(jsonb)') is null then raise exception 'Install SQL29 first; run as postgres';end if;
 if exists(select 1 from pg_roles where rolname='work_tracking_estimates') or to_regclass('private.job_estimates') is not null then raise exception 'Estimates already exist; never reinstall';end if;
end;$preflight$;
create role work_tracking_estimates nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_estimates to postgres;
grant usage,create on schema public,private to work_tracking_estimates;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.receive_text(jsonb,text,integer,boolean) to work_tracking_estimates;
grant select on public.profiles,public.business_members,public.businesses,public.jobs,public.job_items,public.customers,public.vehicles,public.job_vehicle_details,public.job_payment_entries,private.warranty_claims to work_tracking_estimates;
-- Narrow privilege for row locks, used only by the scoped RPC; source rows are not changed.
grant update(version) on public.jobs to work_tracking_estimates;
grant update(item_version) on public.job_items to work_tracking_estimates;
grant update(updated_at,updated_by) on public.jobs to work_tracking_estimates;
grant insert on public.job_items,public.job_events to work_tracking_estimates;
grant select on public.service_templates to work_tracking_estimates;
grant execute on function private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_estimates;
create policy estimates_templates on public.service_templates for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=service_templates.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy estimates_requested_insert on public.job_items for insert to work_tracking_estimates with check(kind='service' and service_status='requested' and created_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
create policy estimates_events_insert on public.job_events for insert to work_tracking_estimates with check(actor_user_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
create policy estimates_lock on public.jobs for update to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
create policy estimates_lock on public.job_items for update to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=job_items.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
create policy estimates_profile on public.profiles for select to work_tracking_estimates using(id=(select private.request_actor_id()));
create policy estimates_member on public.business_members for select to work_tracking_estimates using(user_id=(select private.request_actor_id()) and is_active);
create policy estimates_business on public.businesses for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active));
do $policies$ declare t text;begin
 foreach t in array array['jobs','job_items','customers','vehicles','job_vehicle_details','job_payment_entries'] loop
  execute format('create policy estimates_read on public.%I for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
end;$policies$;
create policy estimates_read on private.warranty_claims for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=warranty_claims.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create table private.job_estimates(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,revision integer not null check(revision between 1 and 100),
 customer_name text not null,lines jsonb not null check(jsonb_typeof(lines)='array' and jsonb_array_length(lines) between 1 and 100),
 total_cents bigint not null check(total_cents>=0),currency text not null default 'MXN' check(currency='MXN'),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 unique(business_id,job_id,id),unique(business_id,job_id,revision),foreign key(business_id,job_id) references public.jobs(business_id,id)
);
create table private.estimate_responses(
 business_id uuid not null,job_id uuid not null,estimate_id uuid not null,status text not null check(status in('accepted','rejected','changes_requested')),
 channel text not null check(channel in('in_person','phone','whatsapp','other')),note text check(note is null or length(note)<=500),
 recorded_by uuid not null references auth.users(id),recorded_at timestamptz not null default now(),
 primary key(business_id,job_id,estimate_id),foreign key(business_id,job_id,estimate_id) references private.job_estimates(business_id,job_id,id)
);
create table private.estimate_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key)
);
do $tables$ declare t text;begin
 foreach t in array array['job_estimates','estimate_responses','estimate_receipts'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on private.%I to work_tracking_estimates',t);
  execute format('create policy estimates_read on private.%I for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
  execute format('create policy estimates_insert on private.%I for insert to work_tracking_estimates with check(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role=''owner''))',t,t);
 end loop;
end;$tables$;
create function private.estimate_scope(biz uuid,owner_only boolean default false) returns uuid language plpgsql security invoker set search_path='' as $body$
declare actor uuid:=private.request_actor_id();begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active and (not owner_only or m.role='owner')) then raise exception using message='ACCESS_DENIED';end if;return actor;
end;$body$;
alter function private.estimate_scope(uuid,boolean) owner to work_tracking_estimates;
revoke all on function private.estimate_scope(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function private.estimate_scope(uuid,boolean) to work_tracking_estimates;
create function public.read_job_estimates(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;job uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.estimate_scope(biz);
 if not exists(select 1 from public.jobs j where j.business_id=biz and j.id=job) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 return jsonb_build_object('entries',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('response',(select to_jsonb(r) from private.estimate_responses r where r.estimate_id=e.id and r.business_id=biz and r.job_id=job),'matches_current',not exists(select 1 from jsonb_array_elements(e.lines) l left join public.job_items i on i.business_id=biz and i.job_id=job and i.id=(l->>'item_id')::uuid where i.id is null or i.name is distinct from l->>'name' or i.quantity_milli is distinct from (l->>'quantity_milli')::integer or i.unit is distinct from l->>'unit' or i.unit_price_cents is distinct from (l->>'unit_price_cents')::integer)) order by e.revision desc) from private.job_estimates e where e.business_id=biz and e.job_id=job),'[]'::jsonb));
end;$body$;
create function public.write_job_estimate(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;op uuid;eid uuid;expected integer;action text;hash text;prior private.estimate_receipts%rowtype;j public.jobs%rowtype;i public.job_items%rowtype;e private.job_estimates%rowtype;line jsonb;lines jsonb:='[]';total bigint:=0;res jsonb;revision integer;channel text;status text;note text;template uuid;ids jsonb:='[]';begin
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','action','expected_job_version','lines','estimate_id','status','channel','note','services'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.estimate_scope(biz,true);action:=p_request->>'action';
 if action is null or action not in('issue','respond','add_services') or jsonb_typeof(p_request->'expected_job_version') is distinct from 'number' or (p_request->>'expected_job_version')!~'^[1-9][0-9]{0,8}$' then raise exception using message='VALIDATION_ERROR';end if;
 expected:=(p_request->>'expected_job_version')::integer;hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,30));
 select * into prior from private.estimate_receipts r where r.business_id=biz and r.actor_user_id=actor and r.operation_key=op;
 if found then if hash<>prior.request_hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',prior.result);end if;
 select * into j from public.jobs where business_id=biz and id=job for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if j.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 if j.status in('delivered','cancelled') then raise exception using message='JOB_CLOSED';end if;
 select coalesce(max(x.revision),0)+1 into revision from private.job_estimates x where x.business_id=biz and x.job_id=job;
 if action='add_services' then
  if p_request->'lines' is distinct from 'null'::jsonb or p_request->'estimate_id' is distinct from 'null'::jsonb or p_request->'status' is distinct from 'null'::jsonb or p_request->'channel' is distinct from 'null'::jsonb or p_request->'note' is distinct from 'null'::jsonb or jsonb_typeof(p_request->'services') is distinct from 'array' then raise exception using message='VALIDATION_ERROR';end if;
  if jsonb_array_length(p_request->'services') not between 1 and 20 then raise exception using message='VALIDATION_ERROR';end if;
  if (select count(*) from public.job_items x where x.business_id=biz and x.job_id=job)+jsonb_array_length(p_request->'services')>500 then raise exception using message='LIMIT_REACHED';end if;
  for line in select value from jsonb_array_elements(p_request->'services') loop
   perform private.receive_object(line,array['service_template_id','name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions'],'service');
   template:=case when line->'service_template_id'='null'::jsonb then null else private.receive_uuid(line->'service_template_id','service_template_id') end;
   if template is not null and not exists(select 1 from public.service_templates t where t.business_id=biz and t.id=template and not t.is_archived) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
   insert into public.job_items(business_id,job_id,kind,service_status,service_template_id,name,description,quantity_milli,unit,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by)
   values(biz,job,'service','requested',template,private.receive_text(line->'name','name',200,true),private.receive_text(line->'description','description',2000,false),1000,'servicio',private.item_integer(line->'unit_price_cents','unit_price_cents',0,100000000,false),private.item_integer(line->'warranty_months','warranty_months',0,120,false),private.receive_text(line->'warranty_coverage','warranty_coverage',2000,false),private.receive_text(line->'warranty_exclusions','warranty_exclusions',2000,false),actor) returning id into eid;
   ids:=ids||jsonb_build_array(eid);
   insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data) values(biz,job,'job_details_updated',actor,j.version+1,jsonb_build_object('action','requested_service_added','item_id',eid));
  end loop;
  update public.jobs set version=version+1,updated_by=actor,updated_at=now() where business_id=biz and id=job;
  res:=jsonb_build_object('item_ids',ids,'job_version',j.version+1);
 elsif action='issue' then
  if p_request->'services' is distinct from 'null'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
  if revision>100 then raise exception using message='LIMIT_REACHED';end if;
  if p_request->'estimate_id' is distinct from 'null'::jsonb or p_request->'status' is distinct from 'null'::jsonb or p_request->'channel' is distinct from 'null'::jsonb or p_request->'note' is distinct from 'null'::jsonb or jsonb_typeof(p_request->'lines') is distinct from 'array' then raise exception using message='VALIDATION_ERROR';end if;
  if jsonb_array_length(p_request->'lines') not between 1 and 100 then raise exception using message='VALIDATION_ERROR';end if;
  for line in select value from jsonb_array_elements(p_request->'lines') order by value->>'item_id' loop
   perform private.receive_object(line,array['item_id','item_version'],'line');eid:=private.receive_uuid(line->'item_id','item_id');
   if jsonb_typeof(line->'item_version') is distinct from 'number' or (line->>'item_version')!~'^[1-9][0-9]{0,8}$' or exists(select 1 from jsonb_array_elements(lines) x where x->>'item_id'=eid::text) then raise exception using message='VALIDATION_ERROR';end if;
   select * into i from public.job_items where business_id=biz and job_id=job and id=eid for update;
   if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
   if i.item_version<>(line->>'item_version')::integer then raise exception using message='VERSION_CONFLICT';end if;
   if i.unit_price_cents is null or i.service_status='performed' or i.material_status='used' then raise exception using message='INVALID_ESTIMATE_ITEM';end if;
   lines:=lines||jsonb_build_array(jsonb_build_object('item_id',i.id,'kind',i.kind,'name',i.name,'quantity_milli',i.quantity_milli,'unit',i.unit,'unit_price_cents',i.unit_price_cents,'line_total_cents',round(i.quantity_milli::numeric*i.unit_price_cents/1000)::bigint));
   total:=total+round(i.quantity_milli::numeric*i.unit_price_cents/1000)::bigint;
  end loop;
  insert into private.job_estimates(business_id,job_id,revision,customer_name,lines,total_cents,created_by) values(biz,job,revision,(select c.name from public.customers c where c.business_id=biz and c.id=j.customer_id),lines,total,actor) returning * into e;
  res:=jsonb_build_object('estimate_id',e.id,'revision',e.revision,'status','pending');
 else
  if p_request->'lines' is distinct from 'null'::jsonb or p_request->'services' is distinct from 'null'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
  eid:=private.receive_uuid(p_request->'estimate_id','estimate_id');status:=p_request->>'status';channel:=p_request->>'channel';note:=private.receive_text(p_request->'note','note',500,false);
  if status is null or status not in('accepted','rejected','changes_requested') or channel is null or channel not in('in_person','phone','whatsapp','other') then raise exception using message='VALIDATION_ERROR';end if;
  select * into e from private.job_estimates where business_id=biz and job_id=job and id=eid;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if e.revision<>revision-1 or exists(select 1 from private.estimate_responses r where r.business_id=biz and r.job_id=job and r.estimate_id=eid) then raise exception using message='VERSION_CONFLICT';end if;
  insert into private.estimate_responses(business_id,job_id,estimate_id,status,channel,note,recorded_by) values(biz,job,eid,status,channel,note,actor);
  res:=jsonb_build_object('estimate_id',eid,'revision',e.revision,'status',status);
 end if;
 insert into private.estimate_receipts values(biz,actor,op,hash,res);
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
create function public.read_business_summary(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;daydate date;begin
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');perform private.estimate_scope(biz);
 select (now() at time zone b.timezone)::date into daydate from public.businesses b where b.id=biz;
 return (with charges as(select j.id,j.status,coalesce(sum(round(i.quantity_milli::numeric*i.unit_price_cents/1000)),0) total,case when count(i.id)=0 then 1 else count(i.id) filter(where i.unit_price_cents is null) end missing from public.jobs j left join public.job_items i on i.business_id=biz and i.job_id=j.id where j.business_id=biz and j.status<>'cancelled' group by j.id,j.status),paid as(select p.job_id,sum(case when p.kind='payment' then p.amount_cents else -p.amount_cents end) total from public.job_payment_entries p where p.business_id=biz group by p.job_id)
 select jsonb_build_object('as_of',now(),'currency','MXN','balance_cents',coalesce(sum(greatest(c.total-coalesce(p.total,0),0)) filter(where c.missing=0),0),'jobs_with_balance',count(*) filter(where c.missing=0 and c.total>coalesce(p.total,0)),'jobs_without_total',count(*) filter(where c.missing>0),'open_claims',(select count(*) from private.warranty_claims w where w.business_id=biz and w.status in('received','reviewing')),'pending_estimates',(select count(*) from private.job_estimates e join public.jobs j on j.business_id=e.business_id and j.id=e.job_id where e.business_id=biz and j.status not in('delivered','cancelled') and not exists(select 1 from private.job_estimates newer where newer.business_id=biz and newer.job_id=e.job_id and newer.revision>e.revision) and not exists(select 1 from private.estimate_responses r where r.business_id=biz and r.job_id=e.job_id and r.estimate_id=e.id)),
 'due_soon',(select count(*) from public.jobs j where j.business_id=biz and j.status in('new','in_progress','blocked','completed') and j.planned_delivery_date between daydate and daydate+7),
 'overdue',(select count(*) from public.jobs j where j.business_id=biz and j.status in('new','in_progress','blocked') and j.planned_delivery_date<daydate)) from charges c left join paid p on p.job_id=c.id);
end;$body$;
create function public.export_business_records(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;res jsonb;entry record;begin
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');perform private.estimate_scope(biz,true);
 -- One statement produces a consistent data snapshot; Auth, files and receipts are excluded.
 select jsonb_build_object('format','work-records-v1','business_id',biz,'exported_at',now(),'sections',jsonb_build_object(
 'customers',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.customers where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'assets',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.vehicles where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'jobs',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.jobs where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'job_assets',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.job_vehicle_details where business_id=biz order by job_id limit 10001)c),'[]'::jsonb),
 'items',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.job_items where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from public.job_payment_entries where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'claims',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from private.warranty_claims where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'estimates',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from private.job_estimates where business_id=biz order by id limit 10001)c),'[]'::jsonb),
 'estimate_responses',coalesce((select jsonb_agg(to_jsonb(c)) from (select * from private.estimate_responses where business_id=biz order by estimate_id limit 10001)c),'[]'::jsonb))) into res;
 for entry in select * from jsonb_each(res->'sections') loop if jsonb_array_length(entry.value)>10000 then raise exception using message='EXPORT_TOO_LARGE';end if;end loop;
 return res;
end;$body$;
alter function public.read_business_summary(jsonb) owner to work_tracking_estimates;
alter function public.export_business_records(jsonb) owner to work_tracking_estimates;
revoke all on function public.read_business_summary(jsonb),public.export_business_records(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_business_summary(jsonb),public.export_business_records(jsonb) to authenticated;
alter function public.read_job_estimates(jsonb) owner to work_tracking_estimates;
alter function public.write_job_estimate(jsonb) owner to work_tracking_estimates;
revoke all on function public.read_job_estimates(jsonb),public.write_job_estimate(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_job_estimates(jsonb),public.write_job_estimate(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_estimates;
revoke work_tracking_estimates from postgres;
notify pgrst,'reload schema';commit;
select true as job_estimates_ready,true as business_summary_ready,true as business_export_ready;
