-- SQL13: manual payment ledger. Requires SQL12. Run whole file once as postgres.
-- Contract: docs/job-payments-contract.md. No Auth changes or direct API writes.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.read_workshop_home(jsonb)') is null then raise exception 'Install SQL12 first';end if;
 if to_regclass('public.job_payment_entries') is not null or to_regprocedure('public.write_job_payment(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_payment_writer') then raise exception 'Payments already exist or partial; never reinstall';end if;
 foreach t in array array['public.profiles','public.business_members','public.businesses','public.jobs','public.job_events','public.job_items'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) or not has_table_privilege('authenticated',t,'SELECT') then raise exception 'Missing protected read prerequisite %',t;end if;
 end loop;
 if has_any_column_privilege('authenticated','public.jobs','UPDATE') then raise exception 'Unexpected direct job writes';end if;
end;$preflight$;
create table public.job_payment_entries(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,
 kind text not null check(kind in ('payment','void')),amount_cents integer not null check(amount_cents between 1 and 100000000),
 paid_on date not null check(paid_on between date '0001-01-01' and date '9999-12-31'),
 method text check(method in ('cash','transfer','card','other')),note text check(note is null or length(note)<=2000),
 relates_to uuid,reason text,created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 unique(business_id,job_id,id),foreign key(business_id,job_id) references public.jobs(business_id,id),
 foreign key(business_id,job_id,relates_to) references public.job_payment_entries(business_id,job_id,id),
 check((kind='payment' and relates_to is null and reason is null) or (kind='void' and relates_to is not null and reason is not null and length(btrim(reason)) between 1 and 2000)),
 check(relates_to is null or relates_to<>id));
create unique index payment_one_void on public.job_payment_entries(relates_to) where kind='void';
create index payment_job_history on public.job_payment_entries(business_id,job_id,created_at,id);
alter table public.job_payment_entries enable row level security;
revoke all on public.job_payment_entries from public,anon,authenticated,service_role;
grant select on public.job_payment_entries to authenticated;
create policy payment_api_read on public.job_payment_entries for select to authenticated using(
 exists(select 1 from public.business_members m where m.business_id=job_payment_entries.business_id and m.user_id=(select auth.uid()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select auth.uid())));
create role work_tracking_payment_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_payment_writer to postgres;
grant usage on schema public,private to work_tracking_payment_writer;
grant create on schema public to work_tracking_payment_writer;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_payment_writer;
grant select on public.profiles,public.business_members,public.businesses,public.jobs,public.job_events,public.job_payment_entries to work_tracking_payment_writer;
grant update(version,updated_at,updated_by) on public.jobs to work_tracking_payment_writer;
grant insert on public.job_payment_entries,public.job_events to work_tracking_payment_writer;
create table private.payment_receipts(business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,request_hash text not null check(request_hash~'^[0-9a-f]{64}$'),result jsonb not null check(jsonb_typeof(result)='object'),primary key(business_id,actor_user_id,operation_key));
alter table private.payment_receipts enable row level security;
revoke all on private.payment_receipts from public,anon,authenticated,service_role;
grant select,insert on private.payment_receipts to work_tracking_payment_writer;
grant update(result) on private.payment_receipts to work_tracking_payment_writer;
create policy payment_profile on public.profiles for select to work_tracking_payment_writer using(id=(select private.request_actor_id()));
create policy payment_member on public.business_members for select to work_tracking_payment_writer using(user_id=(select private.request_actor_id()) and is_active);
create policy payment_read on public.businesses for select to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy payment_read on public.jobs for select to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy payment_read on public.job_events for select to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy payment_read on public.job_payment_entries for select to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=job_payment_entries.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy payment_job_audit on public.jobs for update to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and updated_by=(select private.request_actor_id()));
create policy payment_insert on public.job_payment_entries for insert to work_tracking_payment_writer with check(exists(select 1 from public.business_members m where m.business_id=job_payment_entries.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and created_by=(select private.request_actor_id()));
create policy payment_event on public.job_events for insert to work_tracking_payment_writer with check(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()) and event_type='job_details_updated' and data->>'action' in ('payment_recorded','payment_voided'));
create policy payment_receipt_select on private.payment_receipts for select to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=payment_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy payment_receipt_insert on private.payment_receipts for insert to work_tracking_payment_writer  with check(exists(select 1 from public.business_members m where m.business_id=payment_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy payment_receipt_update on private.payment_receipts for update to work_tracking_payment_writer using(exists(select 1 from public.business_members m where m.business_id=payment_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=payment_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.write_job_payment(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;job uuid;op uuid;action text;amount integer;method text;note text;reason text;parent uuid;raw_date text;paid date;tz text;role text;r jsonb;hash text;reserved integer;receipt private.payment_receipts%rowtype;j public.jobs%rowtype;original public.job_payment_entries%rowtype;entry public.job_payment_entries%rowtype;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 action:=private.receive_text(p_request->'action','action',20,true);
 if action='record' then perform private.receive_object(p_request,array['business_id','job_id','operation_key','action','amount_cents','paid_on','method','note'],'request');
 elsif action='void' then perform private.receive_object(p_request,array['business_id','job_id','operation_key','action','payment_id','reason'],'request');else raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 select m.role into role from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active;
 if role is null or not exists(select 1 from public.profiles where id=actor) or (action='void' and role<>'owner') then raise exception using message='ACCESS_DENIED';end if;
 r:=jsonb_build_object('business_id',biz,'job_id',job,'operation_key',op,'action',action);
 if action='record' then
  amount:=private.item_integer(p_request->'amount_cents','amount_cents',1,100000000,true);
  method:=private.receive_text(p_request->'method','method',20);note:=private.receive_text(p_request->'note','note',2000);
  if method is not null and method not in ('cash','transfer','card','other') then raise exception using message='VALIDATION_ERROR';end if;
  raw_date:=private.receive_text(p_request->'paid_on','paid_on',10,true);
  if raw_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception using message='VALIDATION_ERROR';end if;
  begin paid:=raw_date::date;if paid<date '0001-01-01' or paid>date '9999-12-31' or to_char(paid,'YYYY-MM-DD')<>raw_date then raise exception using message='VALIDATION_ERROR';end if;
  exception when invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';end;
  r:=r||jsonb_build_object('amount_cents',amount,'paid_on',paid,'method',method,'note',note);
 else parent:=private.receive_uuid(p_request->'payment_id','payment_id');reason:=private.receive_text(p_request->'reason','reason',2000,true);r:=r||jsonb_build_object('payment_id',parent,'reason',reason);end if;
 hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.payment_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.payment_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then if not(receipt.result ?& array['entry','job_version']) then raise exception 'Incomplete payment receipt';end if;return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 select * into j from public.jobs where business_id=biz and id=job for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 select m.role into role from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active;
 if role is null or (action='void' and role<>'owner') then raise exception using message='ACCESS_DENIED';end if;
 if j.version>=2147483647 or (select count(*) from public.job_payment_entries where business_id=biz and job_id=job)>=500 or (select count(*) from public.job_events where business_id=biz and job_id=job)>=600 then raise exception using message='LIMIT_REACHED';end if;
 if action='record' then
  if j.status='cancelled' then raise exception using message='JOB_CLOSED';end if;
  select timezone into tz from public.businesses where id=biz;
  if tz is null or not exists(select 1 from pg_timezone_names where name=tz) or paid>(now() at time zone tz)::date then raise exception using message='VALIDATION_ERROR';end if;
 else
  select * into original from public.job_payment_entries where business_id=biz and job_id=job and id=parent and kind='payment';
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if exists(select 1 from public.job_payment_entries where relates_to=parent and kind='void') then raise exception using message='ALREADY_VOIDED';end if;
  amount:=original.amount_cents;paid:=original.paid_on;method:=original.method;note:=null;
 end if;
 insert into public.job_payment_entries(business_id,job_id,kind,amount_cents,paid_on,method,note,relates_to,reason,created_by) values(biz,job,case when action='record' then 'payment' else 'void' end,amount,paid,method,note,parent,reason,actor) returning * into entry;
 update public.jobs set version=j.version+1,updated_at=now(),updated_by=actor where business_id=biz and id=job;
 insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,reason,data) values(biz,job,'job_details_updated',actor,j.version+1,reason,jsonb_build_object('action',case when action='record' then 'payment_recorded' else 'payment_voided' end,'entry',to_jsonb(entry)));
 res:=jsonb_build_object('entry',to_jsonb(entry),'job_version',j.version+1);
 update private.payment_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.write_job_payment(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.write_job_payment(jsonb) to authenticated;
alter function public.write_job_payment(jsonb) owner to work_tracking_payment_writer;
revoke create on schema public from work_tracking_payment_writer;
revoke work_tracking_payment_writer from postgres;

create function public.read_job_payments(p_request jsonb) returns jsonb language plpgsql security invoker set search_path='' as $body$
declare biz uuid;job uuid;actor uuid:=auth.uid();res jsonb;tz text;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if jsonb_typeof(p_request) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_request) k where k not in ('business_id','job_id')) or jsonb_typeof(p_request->'business_id') is distinct from 'string' or jsonb_typeof(p_request->'job_id') is distinct from 'string' or p_request->>'business_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or p_request->>'job_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not(p_request ?& array['business_id','job_id']) then raise exception using message='VALIDATION_ERROR';end if;
 biz:=(p_request->>'business_id')::uuid;job:=(p_request->>'job_id')::uuid;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 select timezone into tz from public.businesses where id=biz;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then raise exception using message='VALIDATION_ERROR';end if;
 with items as materialized(select * from public.job_items where business_id=biz and job_id=job),entries as materialized(select * from public.job_payment_entries where business_id=biz and job_id=job)
 select jsonb_build_object('business_id',biz,'job_id',job,'job_version',j.version,'status',j.status,'day',(now() at time zone tz)::date,
 'item_count',(select count(*) from items),'unpriced_count',(select count(*) from items where unit_price_cents is null),
 'total_registered_cents',(select coalesce(sum(floor((quantity_milli::bigint*unit_price_cents+500)::numeric/1000)),0) from items),
 'paid_cents',(select coalesce(sum(case kind when 'payment' then amount_cents::bigint else -amount_cents::bigint end),0) from entries),
 'entries',coalesce((select jsonb_agg(to_jsonb(e) order by created_at,id) from entries e),'[]'::jsonb)) into res from public.jobs j where j.business_id=biz and j.id=job;
 if res is null then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if (res->>'item_count')::integer>500 or jsonb_array_length(res->'entries')>500 then raise exception using message='LIMIT_REACHED';end if;
 return res;
end;$body$;
revoke all on function public.read_job_payments(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_job_payments(jsonb) to authenticated;
do $verify$ begin
 if has_table_privilege('authenticated','public.job_payment_entries','INSERT,UPDATE,DELETE') or has_any_column_privilege('authenticated','public.jobs','UPDATE') or has_function_privilege('anon','public.write_job_payment(jsonb)','EXECUTE') or has_function_privilege('anon','public.read_job_payments(jsonb)','EXECUTE') or pg_has_role('postgres','work_tracking_payment_writer','SET') then raise exception 'Payment boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.write_job_payment(jsonb)','EXECUTE') as authenticated_payment,
 has_function_privilege('anon','public.write_job_payment(jsonb)','EXECUTE') as anon_payment,
 has_table_privilege('authenticated','public.job_payment_entries','INSERT,UPDATE,DELETE') as direct_payment_write;
