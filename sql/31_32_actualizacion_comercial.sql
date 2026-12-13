-- Generated from SQL31/32. Run complete ONCE after SQL30; one atomic transaction.
begin;
-- SQL31. Run complete once as postgres after SQL30. Read-only reports; no Auth/Storage/provider changes.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('private.estimate_scope(uuid,boolean)') is null then raise exception 'Install SQL30 first; run as postgres';end if;
 if to_regprocedure('public.read_business_period(jsonb)') is not null then raise exception 'Period reports already exist; never reinstall';end if;
end;$preflight$;
grant work_tracking_estimates to postgres;
grant create on schema public to work_tracking_estimates;
grant select on public.job_events to work_tracking_estimates;
create policy estimates_events_read on public.job_events for select to work_tracking_estimates using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
create function public.read_business_period(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;start_day date;end_day date;zone text;start_at timestamptz;end_at timestamptz;begin
 perform private.receive_object(p_request,array['business_id','from','to'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');perform private.estimate_scope(biz,true);
 if coalesce(p_request->>'from','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_request->>'to','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using message='VALIDATION_ERROR';end if;
 begin start_day:=(p_request->>'from')::date;end_day:=(p_request->>'to')::date;exception when invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';end;
 if start_day::text<>p_request->>'from' or end_day::text<>p_request->>'to' or end_day<start_day or end_day-start_day>365 or start_day<date '0001-01-01' or end_day>date '9998-12-31' then raise exception using message='VALIDATION_ERROR';end if;
 select b.timezone into zone from public.businesses b where b.id=biz;start_at:=start_day::timestamp at time zone zone;end_at:=(end_day+1)::timestamp at time zone zone;
 return (with cohort as(select j.id,j.status from public.jobs j where j.business_id=biz and j.created_at>=start_at and j.created_at<end_at),charges as(
 select j.id,coalesce(sum(round(i.quantity_milli::numeric*i.unit_price_cents/1000)),0) total,case when count(i.id)=0 then 1 else count(i.id) filter(where i.unit_price_cents is null) end missing from cohort j left join public.job_items i on i.business_id=biz and i.job_id=j.id where j.status<>'cancelled' group by j.id),paid as(
 select p.job_id,sum(case when p.kind='payment' then p.amount_cents else -p.amount_cents end) total from public.job_payment_entries p where p.business_id=biz group by p.job_id),frequent as(
 select i.name,i.unit,sum(i.quantity_milli)::bigint quantity_milli,count(distinct i.job_id) jobs from public.job_items i join cohort j on j.id=i.job_id where i.business_id=biz and i.kind='service' and i.service_status='performed' and j.status<>'cancelled' group by i.name,i.unit order by count(distinct i.job_id) desc,i.name collate "C",i.unit collate "C" limit 20)
 select jsonb_build_object('business_id',biz,'from',start_day,'to',end_day,'timezone',zone,'as_of',now(),'currency','MXN',
 'net_payments_cents',coalesce((select sum(case when p.kind='payment' then p.amount_cents else -p.amount_cents end) from public.job_payment_entries p where p.business_id=biz and p.paid_on between start_day and end_day),0),
 'received_jobs',(select count(*) from cohort),'completed_jobs',(select count(distinct e.job_id) from public.job_events e where e.business_id=biz and e.occurred_at>=start_at and e.occurred_at<end_at and e.data->>'action'='status_changed' and e.data->'after'->>'status'='completed'),
 'cohort_balance_cents',coalesce(sum(greatest(c.total-coalesce(p.total,0),0)) filter(where c.missing=0),0),'cohort_without_total',count(*) filter(where c.missing>0),
 'services',coalesce((select jsonb_agg(to_jsonb(f)) from frequent f),'[]'::jsonb)) from charges c left join paid p on p.job_id=c.id);
end;$body$;
alter function public.read_business_period(jsonb) owner to work_tracking_estimates;
revoke all on function public.read_business_period(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_business_period(jsonb) to authenticated;
revoke create on schema public from work_tracking_estimates;
revoke work_tracking_estimates from postgres;


-- SQL32. Run complete once as postgres after SQL31. Capability links are access grants, not customer accounts.
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.read_business_period(jsonb)') is null then raise exception 'Install SQL31 first; run as postgres';end if;
 if exists(select 1 from pg_roles where rolname='work_tracking_portal') or to_regclass('private.customer_links') is not null then raise exception 'Customer portal already exists; never reinstall';end if;
end;$preflight$;
create role work_tracking_portal nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_portal to postgres;
grant work_tracking_estimates to postgres;
grant usage,create on schema public,private to work_tracking_portal;
grant execute on function private.estimate_scope(uuid,boolean),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.receive_text(jsonb,text,integer,boolean) to work_tracking_portal;
-- Only these columns are available to the inaccessible NOLOGIN definer role; no API role gains source access.
grant select(id) on public.profiles to work_tracking_portal;
grant select(business_id,user_id,role,is_active) on public.business_members to work_tracking_portal;
grant select(id,name) on public.businesses to work_tracking_portal;
grant select(id,business_id,version,status,planned_delivery_date) on public.jobs to work_tracking_portal;
grant select(business_id,job_id,vehicle_id) on public.job_vehicle_details to work_tracking_portal;
grant select(id,business_id,description) on public.vehicles to work_tracking_portal;
grant select(id,business_id,job_id,revision,lines,total_cents,currency,created_at) on private.job_estimates to work_tracking_portal;
grant select(business_id,job_id,estimate_id,status) on private.estimate_responses to work_tracking_portal;
-- Capability selection is enforced in the definer RPC, never via a client-writable session setting.
do $policies$ declare t text;begin
 foreach t in array array['public.profiles','public.business_members','public.businesses','public.jobs','public.job_vehicle_details','public.vehicles','private.job_estimates','private.estimate_responses'] loop
  execute format('create policy portal_definer_read on %s for select to work_tracking_portal using(true)',t);
 end loop;
end;$policies$;
create table private.customer_links(
 id uuid primary key,business_id uuid not null,job_id uuid not null,created_by uuid not null references public.profiles(id),
 token_hash bytea not null unique check(octet_length(token_hash)=32),created_at timestamptz not null default now(),expires_at timestamptz not null,revoked_at timestamptz,
 check(expires_at>created_at and expires_at<=created_at+interval '7 days'),foreign key(business_id,job_id) references public.jobs(business_id,id)
);
create index customer_links_scope on private.customer_links(business_id,job_id);
alter table private.customer_links enable row level security;
alter table private.customer_links force row level security;
revoke all on private.customer_links from public,anon,authenticated,service_role;
grant select,insert on private.customer_links to work_tracking_portal;
grant update(revoked_at) on private.customer_links to work_tracking_portal;
create policy portal_link_read on private.customer_links for select to work_tracking_portal using(true);
create policy portal_link_insert on private.customer_links for insert to work_tracking_portal with check(created_by=(select private.request_actor_id()));
create policy portal_link_revoke on private.customer_links for update to work_tracking_portal using(exists(select 1 from public.business_members m where m.business_id=customer_links.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner'));
grant execute on function private.request_actor_id() to work_tracking_portal;
create function public.manage_customer_link(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;job uuid;actor uuid;action text;op uuid;token text;hash bytea;ver integer;state text;link private.customer_links;begin
 action:=p_request->>'action';
 if action='create' then perform private.receive_object(p_request,array['business_id','job_id','action','operation_key','token','expected_job_version'],'request');
 elsif action in('list','revoke') then perform private.receive_object(p_request,array['business_id','job_id','action'],'request');else raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');actor:=private.estimate_scope(biz,true);
 select j.version,j.status into ver,state from public.jobs j where j.business_id=biz and j.id=job;
 if ver is null then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if action='create' then
  op:=private.receive_uuid(p_request->'operation_key','operation_key');token:=private.receive_text(p_request->'token','token',64,true);
  if token !~ '^[0-9a-f]{64}$' then raise exception using message='VALIDATION_ERROR';end if;hash:=sha256(convert_to(token,'UTF8'));
  select * into link from private.customer_links where id=op;
  if found then
   if link.business_id<>biz or link.job_id<>job or link.created_by<>actor or link.token_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  else
   if state='cancelled' then raise exception using message='JOB_CLOSED';end if;
   if jsonb_typeof(p_request->'expected_job_version') is distinct from 'number' or p_request->>'expected_job_version' is distinct from ver::text then raise exception using message='VERSION_CONFLICT';end if;
   -- Serialize the quota check per job without allowing source-row writes.
   perform pg_advisory_xact_lock(hashtextextended(biz::text||job::text,0));
   if (select count(*) from private.customer_links where business_id=biz and job_id=job)>=100 then raise exception using message='LIMIT_REACHED';end if;
   insert into private.customer_links(id,business_id,job_id,created_by,token_hash,expires_at) values(op,biz,job,actor,hash,now()+interval '7 days') returning * into link;
  end if;
  return jsonb_build_object('id',link.id,'expires_at',link.expires_at,'revoked_at',link.revoked_at);
 elsif action='revoke' then update private.customer_links set revoked_at=coalesce(revoked_at,now()) where business_id=biz and job_id=job;end if;
 return jsonb_build_object('entries',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'expires_at',l.expires_at,'revoked_at',l.revoked_at) order by l.created_at desc,l.id) from private.customer_links l where l.business_id=biz and l.job_id=job),'[]'::jsonb));
end;$body$;
create function public.read_customer_tracking(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare token text;link private.customer_links;begin
 perform private.receive_object(p_request,array['token'],'request');token:=private.receive_text(p_request->'token','token',64,true);
 if token !~ '^[0-9a-f]{64}$' then raise exception using message='LINK_UNAVAILABLE';end if;
 select * into link from private.customer_links l where l.token_hash=sha256(convert_to(token,'UTF8')) and l.revoked_at is null and l.expires_at>now();
 if not found or not exists(select 1 from public.business_members m join public.profiles p on p.id=m.user_id where m.business_id=link.business_id and m.user_id=link.created_by and m.is_active and m.role='owner') then raise exception using message='LINK_UNAVAILABLE';end if;
 return (select jsonb_build_object('business',b.name,'asset',v.description,'status',j.status,'planned_delivery_date',j.planned_delivery_date,'as_of',now(),'expires_at',link.expires_at,
 'estimate',(select jsonb_build_object('revision',e.revision,'lines',(select jsonb_agg(x.value-'item_id' order by x.ordinality) from jsonb_array_elements(e.lines) with ordinality x(value,ordinality)),'total_cents',e.total_cents,'currency',e.currency,'created_at',e.created_at,'response',(select r.status from private.estimate_responses r where r.business_id=e.business_id and r.job_id=e.job_id and r.estimate_id=e.id)) from private.job_estimates e where e.business_id=link.business_id and e.job_id=link.job_id order by e.revision desc limit 1))
 from public.jobs j join public.businesses b on b.id=j.business_id join public.job_vehicle_details d on d.business_id=j.business_id and d.job_id=j.id join public.vehicles v on v.business_id=d.business_id and v.id=d.vehicle_id where j.business_id=link.business_id and j.id=link.job_id);
end;$body$;
alter function public.manage_customer_link(jsonb) owner to work_tracking_portal;
alter function public.read_customer_tracking(jsonb) owner to work_tracking_portal;
revoke all on function public.manage_customer_link(jsonb),public.read_customer_tracking(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.manage_customer_link(jsonb) to authenticated;
grant execute on function public.read_customer_tracking(jsonb) to anon,authenticated;
revoke create on schema public,private from work_tracking_portal;
revoke work_tracking_portal from postgres;
revoke work_tracking_estimates from postgres;

notify pgrst,'reload schema';commit;
select true as period_reports_ready,true as private_customer_tracking_ready;
