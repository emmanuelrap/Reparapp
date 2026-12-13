-- Incremental after SQL13. Read-only batch; no payments, access changes or data writes.
begin;
do $gate$ begin
 if to_regprocedure('public.read_job_payments(jsonb)') is null then raise exception 'Install SQL13 first';end if;
 if to_regprocedure('public.read_job_payment_summaries(jsonb)') is not null then raise exception 'Financial batch already exists; do not reinstall';end if;
end;$gate$;

create function public.read_job_payment_summaries(p_request jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $body$
declare biz uuid;actor uuid:=auth.uid();ids uuid[];tz text;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if jsonb_typeof(p_request) is distinct from 'object' or not(p_request ?& array['business_id','job_ids'])
  or exists(select 1 from jsonb_object_keys(p_request) k where k not in ('business_id','job_ids'))
  or jsonb_typeof(p_request->'business_id') is distinct from 'string'
  or p_request->>'business_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or jsonb_typeof(p_request->'job_ids') is distinct from 'array' then raise exception using message='VALIDATION_ERROR';end if;
 if jsonb_array_length(p_request->'job_ids') not between 1 and 20
  or exists(select 1 from jsonb_array_elements(p_request->'job_ids') e where jsonb_typeof(e) is distinct from 'string' or e#>>'{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then raise exception using message='VALIDATION_ERROR';end if;
 biz:=(p_request->>'business_id')::uuid;
 select array_agg(value::uuid) into ids from jsonb_array_elements_text(p_request->'job_ids');
 if cardinality(ids)<>(select count(distinct id) from unnest(ids) id) then raise exception using message='VALIDATION_ERROR';end if;
 if not exists(select 1 from public.profiles where id=actor)
  or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 select timezone into tz from public.businesses where id=biz;
 if tz is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception using message='VALIDATION_ERROR';end if;
 -- Independent aggregates avoid multiplying items by payments. All amounts/version share one statement snapshot.
 with selected as materialized(select id,version,status from public.jobs where business_id=biz and id=any(ids)),
 items as(select job_id,count(*) as item_count,count(*) filter(where unit_price_cents is null) as unpriced_count,
  coalesce(sum(floor((quantity_milli::bigint*unit_price_cents+500)::numeric/1000)),0) as total
  from public.job_items where business_id=biz and job_id=any(ids) group by job_id),
 payments as(select job_id,count(*) as entry_count,coalesce(sum(case kind when 'payment' then amount_cents::bigint else -amount_cents::bigint end),0) as paid
  from public.job_payment_entries where business_id=biz and job_id=any(ids) group by job_id)
 select jsonb_build_object('business_id',biz,'day',(now() at time zone tz)::date,'items',coalesce(jsonb_agg(jsonb_build_object(
  'business_id',biz,'job_id',j.id,'job_version',j.version,'status',j.status,
  'item_count',coalesce(i.item_count,0),'unpriced_count',coalesce(i.unpriced_count,0),'total_registered_cents',coalesce(i.total,0),
  'paid_cents',coalesce(p.paid,0),'entry_count',coalesce(p.entry_count,0)) order by j.id),'[]'::jsonb)) into res
 from selected j left join items i on i.job_id=j.id left join payments p on p.job_id=j.id;
 if jsonb_array_length(res->'items')<>cardinality(ids) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if exists(select 1 from jsonb_array_elements(res->'items') e where (e->>'item_count')::bigint>500 or (e->>'entry_count')::bigint>500) then raise exception using message='LIMIT_REACHED';end if;
 return res;
end;$body$;
revoke all on function public.read_job_payment_summaries(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_job_payment_summaries(jsonb) to authenticated;
commit;
notify pgrst,'reload schema';
select true as job_financial_batch_ready,false as payments_created,false as access_changed;
