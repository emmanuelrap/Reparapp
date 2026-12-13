-- SQL12: exact read-only workshop summary and priority pagination. Requires SQL11.
-- Contract: docs/job-followup-contract.md. Execute whole file once as postgres.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.update_job_followup(jsonb)') is null then raise exception 'Install SQL11 first';end if;
 if to_regprocedure('public.read_workshop_home(jsonb)') is not null then raise exception 'Home already installed; never reinstall';end if;
 foreach t in array array['public.profiles','public.business_members','public.businesses','public.jobs','public.customers','public.job_vehicle_details','public.vehicles'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) or not has_table_privilege('authenticated',t,'SELECT') then raise exception 'Missing protected read prerequisite %',t;end if;
 end loop;
end;$preflight$;
create index jobs_home_state_date_idx on public.jobs(business_id,status,planned_delivery_date,id);
create function public.read_workshop_home(p_request jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $body$
declare actor uuid:=auth.uid();biz uuid;tz text;today date;cursor_rank integer;cursor_date date;cursor_id uuid;cur jsonb;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if jsonb_typeof(p_request) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_request) k where k not in ('business_id','cursor')) then raise exception using message='VALIDATION_ERROR';end if;
 if jsonb_typeof(p_request->'business_id') is distinct from 'string' or p_request->>'business_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception using message='VALIDATION_ERROR';end if;
 biz:=(p_request->>'business_id')::uuid;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 select timezone into tz from public.businesses where id=biz;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then raise exception using message='VALIDATION_ERROR';end if;
 today:=(now() at time zone tz)::date;
 cur:=p_request->'cursor';
 if cur is not null and cur<>'null'::jsonb then
  if jsonb_typeof(cur) is distinct from 'object' or not(cur ?& array['day','rank','date','id']) or exists(select 1 from jsonb_object_keys(cur) k where k not in ('day','rank','date','id')) then raise exception using message='VALIDATION_ERROR';end if;
  if jsonb_typeof(cur->'rank') is distinct from 'number' or cur->>'rank' !~ '^[0-3]$' or jsonb_typeof(cur->'date') is distinct from 'string' or cur->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or jsonb_typeof(cur->'id') is distinct from 'string' or cur->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception using message='VALIDATION_ERROR';end if;
  if cur->>'day' is distinct from to_char(today,'YYYY-MM-DD') then raise exception using message='DAY_CHANGED';end if;
  cursor_rank:=(cur->>'rank')::integer;cursor_id:=(cur->>'id')::uuid;
  begin cursor_date:=(cur->>'date')::date;
   if cursor_date<date '0001-01-01' or cursor_date>date '9999-12-31' or to_char(cursor_date,'YYYY-MM-DD')<>cur->>'date' then raise exception using message='VALIDATION_ERROR';end if;
  exception when invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';end;
 end if;
 with all_jobs as materialized (select * from public.jobs where business_id=biz),
 priority as (
  select j.*,case when j.planned_delivery_date<today then 0 when j.status='blocked' then 1 when j.planned_delivery_date=today then 2 else 3 end as priority_rank,
   coalesce(j.planned_delivery_date,date '9999-12-31') as sort_date
  from all_jobs j where j.status not in ('delivered','cancelled') and (j.status in ('blocked','completed') or j.planned_delivery_date<=today)
 ), candidates as (select * from priority where cursor_rank is null or (priority_rank,sort_date,id)>(cursor_rank,cursor_date,cursor_id) order by priority_rank,sort_date,id limit 21),
 page as (select *,row_number() over(order by priority_rank,sort_date,id) as rn from candidates),
 cards as (
  select p.rn,p.priority_rank,p.sort_date,p.id,to_jsonb(p)-array['priority_rank','sort_date','rn']||jsonb_build_object('customer',to_jsonb(c),'vehicle_detail',jsonb_build_object('business_id',l.business_id,'job_id',l.job_id,'vehicle',to_jsonb(v))) as item
  from page p left join public.customers c on c.id=p.customer_id and c.business_id=p.business_id
  left join public.job_vehicle_details l on l.job_id=p.id and l.business_id=p.business_id
  left join public.vehicles v on v.id=l.vehicle_id and v.business_id=l.business_id
 )
 select jsonb_build_object('business_id',biz,'day',today,'total',(select count(*) from all_jobs),
  'counts',(select jsonb_build_object('new',count(*) filter(where status='new'),'in_progress',count(*) filter(where status='in_progress'),'blocked',count(*) filter(where status='blocked'),'completed',count(*) filter(where status='completed'),'delivered',count(*) filter(where status='delivered'),'cancelled',count(*) filter(where status='cancelled')) from all_jobs),
  'priority_count',(select count(*) from priority),
  'items',coalesce((select jsonb_agg(item order by priority_rank,sort_date,id) from cards where rn<=20),'[]'::jsonb),
  'next_cursor',case when (select count(*) from page)>20 then (select jsonb_build_object('day',today,'rank',priority_rank,'date',sort_date,'id',id) from page where rn=20) else null end
 ) into res;
 return res;
end;$body$;
revoke all on function public.read_workshop_home(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_workshop_home(jsonb) to authenticated;
do $verify$ begin
 if (select prosecdef from pg_proc where oid='public.read_workshop_home(jsonb)'::regprocedure) or has_function_privilege('anon','public.read_workshop_home(jsonb)','EXECUTE') or not has_function_privilege('authenticated','public.read_workshop_home(jsonb)','EXECUTE') or has_any_column_privilege('authenticated','public.jobs','UPDATE') then raise exception 'Home read boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.read_workshop_home(jsonb)','EXECUTE') as authenticated_home,
 has_function_privilege('anon','public.read_workshop_home(jsonb)','EXECUTE') as anon_home,
 (select prosecdef from pg_proc where oid='public.read_workshop_home(jsonb)'::regprocedure) as security_definer;
