-- SQL19: editable client/vehicle records, with receipts and immutable relationships.
-- Requires SQL18. Run entire file once as postgres. No seed or direct client writes.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.write_supply_catalog(jsonb)') is null then raise exception 'Install SQL18 first';end if;
 if to_regprocedure('public.edit_customer_record(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_records') then raise exception 'Records already installed; never reinstall';end if;
end;$preflight$;
create role work_tracking_records nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_records to postgres;
grant usage,create on schema public,private to work_tracking_records;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_records;
grant select on public.profiles,public.business_members,public.customers,public.vehicles to work_tracking_records;
grant update(name,phone,address,internal_note,version,updated_at,updated_by) on public.customers to work_tracking_records;
grant update(description,brand,model,plate,internal_note,version,updated_at,updated_by) on public.vehicles to work_tracking_records;
create table private.record_receipts(business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key));
create table private.record_events(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),kind text not null check(kind in ('customer','vehicle')),record_id uuid not null,record_version integer not null,before_data jsonb not null,after_data jsonb not null,occurred_at timestamptz not null default now(),unique(business_id,kind,record_id,record_version));
revoke all on private.record_receipts,private.record_events from public,anon,authenticated,service_role;
alter table private.record_receipts enable row level security;alter table private.record_events enable row level security;
grant select,insert on private.record_receipts to work_tracking_records;grant update(result) on private.record_receipts to work_tracking_records;
grant insert on private.record_events to work_tracking_records;
create policy record_profile on public.profiles for select to work_tracking_records using(id=(select private.request_actor_id()));
create policy record_member on public.business_members for select to work_tracking_records using(user_id=(select private.request_actor_id()) and is_active);
create policy records_customers_select on public.customers for select to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=customers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy records_customers_update on public.customers for update to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=customers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=customers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy records_vehicles_select on public.vehicles for select to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy records_vehicles_update on public.vehicles for update to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy records_record_receipts_select on private.record_receipts for select to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=record_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy records_record_receipts_insert on private.record_receipts for insert to work_tracking_records  with check(exists(select 1 from public.business_members m where m.business_id=record_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy records_record_receipts_update on private.record_receipts for update to work_tracking_records using(exists(select 1 from public.business_members m where m.business_id=record_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=record_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy records_record_events_insert on private.record_events for insert to work_tracking_records  with check(exists(select 1 from public.business_members m where m.business_id=record_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.edit_customer_record(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;target uuid;kind text;expected integer;fields jsonb;r jsonb;hash text;reserved integer;receipt private.record_receipts%rowtype;c public.customers%rowtype;v public.vehicles%rowtype;before_data jsonb;after_data jsonb;changed boolean;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','operation_key','kind','record_id','expected_version','fields'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');target:=private.receive_uuid(p_request->'record_id','record_id');
 kind:=private.receive_text(p_request->'kind','kind',20,true);expected:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,true);
 if kind not in ('customer','vehicle') then raise exception using message='VALIDATION_ERROR',detail='kind';end if;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 fields:=p_request->'fields';
 perform private.receive_object(fields,case when kind='customer' then array['name','phone','address','internal_note'] else array['description','brand','model','plate','internal_note'] end,'fields');
 if kind='customer' then
  if not(fields ?& array['name','phone','address','internal_note']) then raise exception using message='VALIDATION_ERROR',detail='fields';end if;
  fields:=jsonb_build_object('name',private.receive_text(fields->'name','name',200,true),'phone',private.receive_text(fields->'phone','phone',40),'address',private.receive_text(fields->'address','address',500),'internal_note',private.receive_text(fields->'internal_note','internal_note',4000));
 else
  if not(fields ?& array['description','brand','model','plate','internal_note']) then raise exception using message='VALIDATION_ERROR',detail='fields';end if;
  fields:=jsonb_build_object('description',private.receive_text(fields->'description','description',200,true),'brand',private.receive_text(fields->'brand','brand',100),'model',private.receive_text(fields->'model','model',100),'plate',private.receive_text(fields->'plate','plate',30),'internal_note',private.receive_text(fields->'internal_note','internal_note',4000));
 end if;
 r:=jsonb_build_object('business_id',biz,'operation_key',op,'kind',kind,'record_id',target,'expected_version',expected,'fields',fields);hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.record_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.record_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 if kind='customer' then
  select * into c from public.customers where business_id=biz and id=target and archived_at is null for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if c.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
  before_data:=to_jsonb(c);changed:=jsonb_build_object('name',c.name,'phone',c.phone,'address',c.address,'internal_note',c.internal_note) is distinct from fields;
  if changed then update public.customers set name=fields->>'name',phone=fields->>'phone',address=fields->>'address',internal_note=fields->>'internal_note',version=version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into c;end if;
  after_data:=to_jsonb(c);
 else
  select * into v from public.vehicles where business_id=biz and id=target and archived_at is null for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if v.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
  before_data:=to_jsonb(v);changed:=jsonb_build_object('description',v.description,'brand',v.brand,'model',v.model,'plate',v.plate,'internal_note',v.internal_note) is distinct from fields;
  if changed then update public.vehicles set description=fields->>'description',brand=fields->>'brand',model=fields->>'model',plate=fields->>'plate',internal_note=fields->>'internal_note',version=version+1,updated_at=now(),updated_by=actor where business_id=biz and id=target returning * into v;end if;
  after_data:=to_jsonb(v);
 end if;
 if changed then insert into private.record_events(business_id,actor_user_id,kind,record_id,record_version,before_data,after_data) values(biz,actor,kind,target,(after_data->>'version')::integer,before_data,after_data);end if;
 res:=jsonb_build_object('kind',kind,'entry',after_data,'changed',changed);
 update private.record_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.edit_customer_record(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.edit_customer_record(jsonb) to authenticated;
alter function public.edit_customer_record(jsonb) owner to work_tracking_records;
revoke create on schema public,private from work_tracking_records;revoke work_tracking_records from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.edit_customer_record(jsonb)','EXECUTE')
 or has_function_privilege('anon','public.edit_customer_record(jsonb)','EXECUTE')
 or has_any_column_privilege('authenticated','public.customers','UPDATE')
 or has_any_column_privilege('authenticated','public.vehicles','UPDATE')
 or has_table_privilege('authenticated','private.record_receipts','SELECT,INSERT,UPDATE,DELETE')
 or pg_has_role('postgres','work_tracking_records','SET') then raise exception 'Record boundary failed';end if;
end;$verify$;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.edit_customer_record(jsonb)','EXECUTE') as authenticated_record_edit,
 has_function_privilege('anon','public.edit_customer_record(jsonb)','EXECUTE') as anon_record_edit,
 has_any_column_privilege('authenticated','public.customers','UPDATE') or has_any_column_privilege('authenticated','public.vehicles','UPDATE') as direct_record_write;
