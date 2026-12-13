-- SQL21: shared workshop contact/signature/templates, no Auth or historical changes.
-- Requires SQL19. Run complete once as postgres; do not reinstall.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.edit_customer_record(jsonb)') is null then raise exception 'Install SQL19 first';end if;
 if to_regclass('private.business_settings') is not null or exists(select 1 from pg_roles where rolname='work_tracking_settings') then raise exception 'Settings already installed; never reinstall';end if;
end;$preflight$;
create table private.business_settings(business_id uuid primary key references public.businesses(id),fields jsonb not null check(jsonb_typeof(fields)='object'),version integer not null check(version>0),updated_by uuid not null references auth.users(id),updated_at timestamptz not null default now());
create table private.settings_receipts(business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key));
create table private.settings_events(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),version integer not null,before_fields jsonb not null,after_fields jsonb not null,actor_user_id uuid not null references auth.users(id),occurred_at timestamptz not null default now(),unique(business_id,version));
create role work_tracking_settings nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_settings to postgres;
grant usage,create on schema public,private to work_tracking_settings;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_settings;
grant select on public.profiles,public.business_members,public.businesses,private.business_settings,private.settings_receipts to work_tracking_settings;
grant insert on private.business_settings,private.settings_receipts,private.settings_events to work_tracking_settings;
grant update(fields,version,updated_by,updated_at) on private.business_settings to work_tracking_settings;
grant update(result) on private.settings_receipts to work_tracking_settings;
create policy settings_profile on public.profiles for select to work_tracking_settings using(id=(select private.request_actor_id()));
create policy settings_member on public.business_members for select to work_tracking_settings using(user_id=(select private.request_actor_id()) and is_active);
create policy settings_businesses_select on public.businesses for select to work_tracking_settings using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
alter table private.business_settings enable row level security;revoke all on private.business_settings from public,anon,authenticated,service_role;
create policy settings_business_settings_select on private.business_settings for select to work_tracking_settings using(exists(select 1 from public.business_members m where m.business_id=business_settings.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy settings_business_settings_insert on private.business_settings for insert to work_tracking_settings with check(exists(select 1 from public.business_members m where m.business_id=business_settings.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy settings_business_settings_update on private.business_settings for update to work_tracking_settings using(exists(select 1 from public.business_members m where m.business_id=business_settings.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=business_settings.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
alter table private.settings_receipts enable row level security;revoke all on private.settings_receipts from public,anon,authenticated,service_role;
create policy settings_settings_receipts_select on private.settings_receipts for select to work_tracking_settings using(exists(select 1 from public.business_members m where m.business_id=settings_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy settings_settings_receipts_insert on private.settings_receipts for insert to work_tracking_settings with check(exists(select 1 from public.business_members m where m.business_id=settings_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy settings_settings_receipts_update on private.settings_receipts for update to work_tracking_settings using(exists(select 1 from public.business_members m where m.business_id=settings_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=settings_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
alter table private.settings_events enable row level security;revoke all on private.settings_events from public,anon,authenticated,service_role;
create policy settings_settings_events_insert on private.settings_events for insert to work_tracking_settings with check(exists(select 1 from public.business_members m where m.business_id=settings_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active and m.role='owner') and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create function private.normalize_business_settings(input jsonb) returns jsonb language plpgsql immutable set search_path='' as $body$
declare r jsonb:='{}';key text;v text;begin
perform private.receive_object(input,array['contact_phone','address','signature','template_received','template_progress','template_blocked','template_completed','include_summary_default'],'fields');
if not(input ?& array['contact_phone','address','signature','template_received','template_progress','template_blocked','template_completed','include_summary_default']) then raise exception using message='VALIDATION_ERROR';end if;
v:=private.receive_text(input->'contact_phone','contact_phone',40);
r:=r||jsonb_build_object('contact_phone',v);
v:=private.receive_text(input->'address','address',500);
r:=r||jsonb_build_object('address',v);
v:=private.receive_text(input->'signature','signature',200);
r:=r||jsonb_build_object('signature',v);
v:=private.receive_text(input->'template_received','template_received',2000);
if v is not null and regexp_replace(v,'\{(cliente|vehiculo|taller)\}','','g') ~ '[{}]' then raise exception using message='VALIDATION_ERROR';end if;
if v is not null and char_length(regexp_replace(v,'\{(cliente|vehiculo|taller)\}',repeat('x',200),'g'))>3000 then raise exception using message='VALIDATION_ERROR';end if;
r:=r||jsonb_build_object('template_received',v);
v:=private.receive_text(input->'template_progress','template_progress',2000);
if v is not null and regexp_replace(v,'\{(cliente|vehiculo|taller)\}','','g') ~ '[{}]' then raise exception using message='VALIDATION_ERROR';end if;
if v is not null and char_length(regexp_replace(v,'\{(cliente|vehiculo|taller)\}',repeat('x',200),'g'))>3000 then raise exception using message='VALIDATION_ERROR';end if;
r:=r||jsonb_build_object('template_progress',v);
v:=private.receive_text(input->'template_blocked','template_blocked',2000);
if v is not null and regexp_replace(v,'\{(cliente|vehiculo|taller)\}','','g') ~ '[{}]' then raise exception using message='VALIDATION_ERROR';end if;
if v is not null and char_length(regexp_replace(v,'\{(cliente|vehiculo|taller)\}',repeat('x',200),'g'))>3000 then raise exception using message='VALIDATION_ERROR';end if;
r:=r||jsonb_build_object('template_blocked',v);
v:=private.receive_text(input->'template_completed','template_completed',2000);
if v is not null and regexp_replace(v,'\{(cliente|vehiculo|taller)\}','','g') ~ '[{}]' then raise exception using message='VALIDATION_ERROR';end if;
if v is not null and char_length(regexp_replace(v,'\{(cliente|vehiculo|taller)\}',repeat('x',200),'g'))>3000 then raise exception using message='VALIDATION_ERROR';end if;
r:=r||jsonb_build_object('template_completed',v);
if jsonb_typeof(input->'include_summary_default')<>'boolean' then raise exception using message='VALIDATION_ERROR';end if;return r||jsonb_build_object('include_summary_default',(input->>'include_summary_default')::boolean);end;$body$;
revoke all on function private.normalize_business_settings(jsonb) from public,anon,authenticated,service_role;grant execute on function private.normalize_business_settings(jsonb) to work_tracking_settings;
create function public.read_business_settings(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();biz uuid;b public.businesses%rowtype;row private.business_settings%rowtype;begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
select * into b from public.businesses where id=biz;select * into row from private.business_settings where business_id=biz;return jsonb_build_object('business_id',biz,'name',b.name,'timezone',b.timezone,'currency',b.currency,'version',coalesce(row.version,0),'fields',coalesce(row.fields,jsonb_build_object('contact_phone',null,'address',null,'signature',null,'template_received',null,'template_progress',null,'template_blocked',null,'template_completed',null,'include_summary_default',false)));end;$body$;
create function public.write_business_settings(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;expected integer;fields jsonb;previous jsonb;r jsonb;hash text;receipt private.settings_receipts%rowtype;row private.business_settings%rowtype;b public.businesses%rowtype;reserved integer;changed boolean;res jsonb;begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','operation_key','expected_version','fields'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');expected:=private.item_integer(p_request->'expected_version','expected_version',0,2147483646,true);fields:=private.normalize_business_settings(p_request->'fields');
if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active and role='owner') then raise exception using message='ACCESS_DENIED';end if;
r:=jsonb_build_object('business_id',biz,'operation_key',op,'expected_version',expected,'fields',fields);hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.settings_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.settings_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text,21));select * into row from private.business_settings where business_id=biz;
 if coalesce(row.version,0)<>expected then raise exception using message='VERSION_CONFLICT';end if;
previous:=coalesce(row.fields,jsonb_build_object('contact_phone',null,'address',null,'signature',null,'template_received',null,'template_progress',null,'template_blocked',null,'template_completed',null,'include_summary_default',false));changed:=previous is distinct from fields;
if changed then
 insert into private.business_settings values(biz,fields,1,actor,now()) on conflict(business_id) do update set fields=excluded.fields,version=business_settings.version+1,updated_by=actor,updated_at=now() returning * into row;
 insert into private.settings_events(business_id,version,before_fields,after_fields,actor_user_id) values(biz,row.version,previous,fields,actor);
 end if;
 select * into b from public.businesses where id=biz;
res:=jsonb_build_object('entry',jsonb_build_object('business_id',biz,'name',b.name,'timezone',b.timezone,'currency',b.currency,'version',coalesce(row.version,0),'fields',coalesce(row.fields,jsonb_build_object('contact_phone',null,'address',null,'signature',null,'template_received',null,'template_progress',null,'template_blocked',null,'template_completed',null,'include_summary_default',false))),'changed',changed);update private.settings_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;return jsonb_build_object('ok',true,'replayed',false,'data',res);end;$body$;
alter function public.read_business_settings(jsonb) owner to work_tracking_settings;revoke all on function public.read_business_settings(jsonb) from public,anon,authenticated,service_role;grant execute on function public.read_business_settings(jsonb) to authenticated;
alter function public.write_business_settings(jsonb) owner to work_tracking_settings;revoke all on function public.write_business_settings(jsonb) from public,anon,authenticated,service_role;grant execute on function public.write_business_settings(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_settings;revoke work_tracking_settings from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.write_business_settings(jsonb)','EXECUTE') or has_function_privilege('anon','public.write_business_settings(jsonb)','EXECUTE') or has_table_privilege('authenticated','private.business_settings','SELECT') or pg_has_role('postgres','work_tracking_settings','SET') then raise exception 'Settings privilege boundary failed';end if;end;$verify$;
notify pgrst,'reload schema';commit;
