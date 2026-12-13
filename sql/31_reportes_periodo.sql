-- SQL31. Run complete once as postgres after SQL30. Read-only reports; no Auth/Storage/provider changes.
begin;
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
notify pgrst,'reload schema';commit;
select true as period_reports_ready;
