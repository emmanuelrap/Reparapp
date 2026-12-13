-- SQL26: owner self-onboarding, repair presets and typed repair assets. Install once after SQL25.
-- No Auth users, passwords, emails, subscriptions or existing business data are created by installation.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('private.team_email()') is null or to_regprocedure('public.search_workshop_jobs(jsonb)') is null then raise exception 'Run as postgres after SQL24 and SQL25';end if;
 if to_regprocedure('public.complete_owner_setup(jsonb)') is not null or exists(select 1 from pg_roles where rolname='work_tracking_business') then raise exception 'SQL26 already exists; stop, never reinstall';end if;
end;$preflight$;
alter table public.businesses add column repair_sector text not null default 'automotive',add column sector_version integer not null default 1 check(sector_version>0);
alter table public.businesses add constraint businesses_repair_sector_check check(repair_sector in ('automotive','motorcycle','heavy_vehicle','bicycle','electric_mobility','mobile','computer','console','drone','camera','audio_tv','printing','networking','home_appliance','refrigeration','air_conditioning','power_tools','small_engines','industrial_machinery','agricultural_equipment','water_pumps','sewing_equipment','musical_instruments','watches_jewelry','leather_goods','furniture','other_repair'));
alter table public.vehicles add column asset_kind text not null default 'vehicle' check(asset_kind in ('vehicle','device','equipment','item')),add column serial_number text check(serial_number is null or (serial_number=btrim(serial_number) and char_length(serial_number) between 1 and 100));
-- Same IDs and relationships. Legacy physical names do not imply that all received assets are cars.
-- Append columns to the invoker view without changing existing column positions.
do $view$ declare cols text;begin
 select string_agg('v.'||quote_ident(a.attname),',' order by a.attnum) into cols from pg_attribute a where a.attrelid='public.customer_vehicle_options'::regclass and a.attnum>0 and not a.attisdropped and a.attname<>'last_received_at';
 execute 'create or replace view public.customer_vehicle_options with(security_invoker=true) as select '||cols||', (select max(j.created_at) from public.job_vehicle_details d join public.jobs j on j.business_id=d.business_id and j.id=d.job_id where d.business_id=v.business_id and d.vehicle_id=v.id and j.customer_id=v.customer_id) as last_received_at,v.asset_kind,v.serial_number from public.vehicles v';
end;$view$;
create table private.owner_setups(actor_id uuid primary key references auth.users(id),operation_key uuid not null,request_hash text not null,business_id uuid not null references public.businesses(id),result jsonb not null,created_at timestamptz not null default now());
create table private.business_receipts(business_id uuid not null references public.businesses(id),actor_id uuid not null references auth.users(id),operation_type text not null check(operation_type in ('sector','receive_asset','edit_asset')),operation_key uuid not null,request_hash text not null,result jsonb not null,primary key(business_id,actor_id,operation_type,operation_key));
create table private.sector_events(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),before_sector text not null,after_sector text not null,version integer not null,actor_id uuid not null references auth.users(id),occurred_at timestamptz not null default now(),unique(business_id,version));
create table private.asset_metadata_events(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),asset_id uuid not null,actor_id uuid not null references auth.users(id),before_serial text,after_serial text,version integer not null,occurred_at timestamptz not null default now(),foreign key(business_id,asset_id) references public.vehicles(business_id,id));
revoke all on private.asset_metadata_events from public,anon,authenticated,service_role;
alter table private.asset_metadata_events enable row level security;
revoke all on private.owner_setups,private.business_receipts,private.sector_events from public,anon,authenticated,service_role;
alter table private.owner_setups enable row level security;alter table private.business_receipts enable row level security;alter table private.sector_events enable row level security;
create role work_tracking_business nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_business to postgres;
grant usage,create on schema public to work_tracking_business;grant usage on schema private to work_tracking_business;
grant execute on function private.is_known_timezone(text) to work_tracking_business;
grant execute on function private.request_actor_id(),private.team_email(),private.team_is_owner(uuid),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_business;
grant select on public.profiles,public.business_members,public.businesses,public.vehicles,private.business_receipts to work_tracking_business;
grant insert on private.business_receipts,private.sector_events to work_tracking_business;
grant insert on private.asset_metadata_events to work_tracking_business;
grant update(result) on private.business_receipts to work_tracking_business;
grant update(repair_sector,sector_version,updated_at) on public.businesses to work_tracking_business;
grant update(asset_kind,serial_number,version,updated_at,updated_by) on public.vehicles to work_tracking_business;
-- Delegate only these existing RPCs as their owners, without retaining role membership.
grant work_tracking_receiver,work_tracking_records to postgres;
set local role work_tracking_receiver;
grant execute on function public.receive_job(jsonb) to work_tracking_business;
set local role postgres;
set local role work_tracking_records;
grant execute on function public.edit_customer_record(jsonb) to work_tracking_business;
set local role postgres;
revoke work_tracking_receiver,work_tracking_records from postgres;
create policy business_profile_read on public.profiles for select to work_tracking_business using(id=(select private.request_actor_id()));
create policy business_member_read on public.business_members for select to work_tracking_business using(user_id=(select private.request_actor_id()));
create policy business_biz_read on public.businesses for select to work_tracking_business using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy business_biz_update on public.businesses for update to work_tracking_business using(private.team_is_owner(id)) with check(private.team_is_owner(id));
create policy business_asset_read on public.vehicles for select to work_tracking_business using(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy business_asset_update on public.vehicles for update to work_tracking_business using(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and updated_by=(select private.request_actor_id()));
create policy business_receipt on private.business_receipts to work_tracking_business using(actor_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=business_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(actor_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=business_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy business_sector_event on private.sector_events for insert to work_tracking_business with check(actor_id=(select private.request_actor_id()) and private.team_is_owner(business_id));
create policy business_asset_event on private.asset_metadata_events for insert to work_tracking_business with check(actor_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=asset_metadata_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));

-- Narrow privileged bootstrapping: verified current Auth identity only; no metadata roles, user IDs or supplied business IDs.
create function private.complete_owner_setup(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $owner$
declare actor uuid:=private.request_actor_id();op uuid;n text;username text;business_name text;sector text;zone text;canonical jsonb;hash text;previous private.owner_setups%rowtype;p public.profiles%rowtype;biz uuid;result jsonb;begin
 perform private.team_email();
 perform private.receive_object(p_request,array['operation_key','name','username','business_name','sector','timezone'],'request');
 op:=private.receive_uuid(p_request->'operation_key','operation_key');n:=private.receive_text(p_request->'name','name',200,true);username:=private.receive_text(p_request->'username','username',40);business_name:=private.receive_text(p_request->'business_name','business_name',200,true);sector:=private.receive_text(p_request->'sector','sector',60,true);zone:=private.receive_text(p_request->'timezone','timezone',100,true);
 if sector not in ('automotive','motorcycle','heavy_vehicle','bicycle','electric_mobility','mobile','computer','console','drone','camera','audio_tv','printing','networking','home_appliance','refrigeration','air_conditioning','power_tools','small_engines','industrial_machinery','agricultural_equipment','water_pumps','sewing_equipment','musical_instruments','watches_jewelry','leather_goods','furniture','other_repair') or not private.is_known_timezone(zone) or username is not null and username !~ '^[a-z0-9][a-z0-9_.-]{2,39}$' then raise exception using message='VALIDATION_ERROR';end if;
 canonical:=jsonb_build_object('operation_key',op,'name',n,'username',username,'business_name',business_name,'sector',sector,'timezone',zone);hash:=encode(sha256(convert_to(canonical::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(actor::text,2601));
 select * into previous from private.owner_setups where actor_id=actor for update;
 if found then
  if previous.operation_key<>op then raise exception using message='OWNER_EXISTS';end if;
  if previous.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  if not private.team_is_owner(previous.business_id) then raise exception using message='ACCESS_DENIED';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',previous.result);
 end if;
 if exists(select 1 from public.business_members where user_id=actor and role='owner') then raise exception using message='OWNER_EXISTS';end if;
 select * into p from public.profiles where id=actor;
 if not found then
  begin insert into public.profiles(id,name,username) values(actor,n,username);
  exception when unique_violation then raise exception using message='USERNAME_TAKEN',detail='username';end;
 end if;
 insert into public.businesses(name,timezone,repair_sector) values(business_name,zone,sector) returning id into biz;
 insert into public.business_members(business_id,user_id,role) values(biz,actor,'owner');
 result:=jsonb_build_object('business_id',biz,'actor_id',actor,'sector',sector);
 insert into private.owner_setups(actor_id,operation_key,request_hash,business_id,result) values(actor,op,hash,biz,result);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$owner$;
revoke all on function private.complete_owner_setup(jsonb) from public,anon,authenticated,service_role;
grant execute on function private.complete_owner_setup(jsonb) to work_tracking_business;
create function public.complete_owner_setup(p_request jsonb) returns jsonb language sql security definer set search_path='' as $$select private.complete_owner_setup(p_request)$$;
create function public.read_business_profile(p_request jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $read$
declare biz uuid;result jsonb;begin
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 if private.request_actor_id() is null then raise exception using message='AUTH_REQUIRED';end if;
 select jsonb_build_object('business_id',id,'sector',repair_sector,'version',sector_version) into result from public.businesses where id=biz;
 if result is null or not exists(select 1 from public.profiles where id=private.request_actor_id()) then raise exception using message='ACCESS_DENIED';end if;return result;
end;$read$;
create function public.change_business_sector(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $sector$
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;sector text;expected integer;previous text;version integer;hash text;receipt private.business_receipts%rowtype;res jsonb;reserved integer;begin
 perform private.receive_object(p_request,array['business_id','operation_key','expected_version','sector'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');sector:=private.receive_text(p_request->'sector','sector',60,true);expected:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,true);
 if not private.team_is_owner(biz) or not exists(select 1 from public.profiles p where p.id=actor) then raise exception using message='ACCESS_DENIED';end if;
 if sector not in ('automotive','motorcycle','heavy_vehicle','bicycle','electric_mobility','mobile','computer','console','drone','camera','audio_tv','printing','networking','home_appliance','refrigeration','air_conditioning','power_tools','small_engines','industrial_machinery','agricultural_equipment','water_pumps','sewing_equipment','musical_instruments','watches_jewelry','leather_goods','furniture','other_repair') then raise exception using message='VALIDATION_ERROR',detail='sector';end if;
 hash:=encode(sha256(convert_to(jsonb_build_object('business_id',biz,'operation_key',op,'expected_version',expected,'sector',sector)::text,'UTF8')),'hex');
 insert into private.business_receipts values(biz,actor,'sector',op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.business_receipts where business_id=biz and actor_id=actor and operation_type='sector' and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 select repair_sector,sector_version into previous,version from public.businesses where id=biz for update;
 if version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 if previous<>sector then
  update public.businesses set repair_sector=sector,sector_version=sector_version+1,updated_at=now() where id=biz returning sector_version into version;
  insert into private.sector_events(business_id,before_sector,after_sector,version,actor_id) values(biz,previous,sector,version,actor);
 end if;
 res:=jsonb_build_object('business_id',biz,'sector',sector,'version',version);update private.business_receipts set result=res where business_id=biz and actor_id=actor and operation_type='sector' and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$sector$;

create function public.receive_asset_job(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $asset$
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;kind text;serial text;legacy jsonb;res jsonb;hash text;receipt private.business_receipts%rowtype;reserved integer;begin
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) or not exists(select 1 from public.profiles p where p.id=actor) then raise exception using message='ACCESS_DENIED';end if;
 perform private.receive_object(p_request,array['business_id','operation_key','customer','vehicle','intake_reason','internal_note','estimated_duration_minutes','planned_delivery_date','requested_services'],'request');
 perform private.receive_object(p_request->'vehicle',case when p_request->'vehicle'->>'mode'='new' then array['mode','description','brand','model','plate','internal_note','asset_kind','serial_number'] else array['mode','id'] end,'vehicle');
 if p_request->'vehicle'->>'mode'='new' then
  kind:=coalesce(private.receive_text(p_request->'vehicle'->'asset_kind','vehicle.asset_kind',20),'vehicle');
  serial:=private.receive_text(p_request->'vehicle'->'serial_number','vehicle.serial_number',100);
  if kind not in ('vehicle','device','equipment','item') or kind<>'vehicle' and nullif(btrim(p_request->'vehicle'->>'plate'),'') is not null then raise exception using message='VALIDATION_ERROR',detail='vehicle.plate';end if;
 end if;
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 insert into private.business_receipts values(biz,actor,'receive_asset',op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.business_receipts where business_id=biz and actor_id=actor and operation_type='receive_asset' and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return receipt.result||jsonb_build_object('replayed',true);end if;
 legacy:=jsonb_set(p_request,'{vehicle}',(p_request->'vehicle')-'asset_kind'-'serial_number');
 res:=public.receive_job(legacy);
 -- Existing legacy receipts cannot silently acquire a different asset kind on a new wrapper retry.
 if (res->>'replayed')::boolean then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if p_request->'vehicle'->>'mode'='new' then update public.vehicles set asset_kind=kind,serial_number=serial where business_id=biz and id=(res->'data'->>'vehicle_id')::uuid;end if;
 update private.business_receipts set result=res where business_id=biz and actor_id=actor and operation_type='receive_asset' and operation_key=op;
 return res;
end;$asset$;
create function public.edit_asset_record(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $edit$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();biz uuid;op uuid;id uuid;serial text;before_serial text;legacy jsonb;res jsonb;hash text;receipt private.business_receipts%rowtype;reserved integer;v public.vehicles%rowtype;changed boolean;begin
 perform private.receive_object(p_request,array['business_id','operation_key','kind','record_id','expected_version','fields'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');id:=private.receive_uuid(p_request->'record_id','record_id');
 if p_request->>'kind'<>'vehicle' or not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 serial:=private.receive_text(p_request->'fields'->'serial_number','serial_number',100);
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 insert into private.business_receipts values(biz,actor,'edit_asset',op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.business_receipts where business_id=biz and actor_id=actor and operation_type='edit_asset' and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return receipt.result||jsonb_build_object('replayed',true);end if;
 select * into v from public.vehicles where business_id=biz and vehicles.id=id and archived_at is null for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if v.asset_kind<>'vehicle' and nullif(btrim(p_request->'fields'->>'plate'),'') is not null then raise exception using message='VALIDATION_ERROR',detail='plate';end if;
 changed:=v.serial_number is distinct from serial;
 before_serial:=v.serial_number;
 legacy:=jsonb_set(p_request,'{fields}',(p_request->'fields')-'serial_number');res:=public.edit_customer_record(legacy);
 if (res->>'replayed')::boolean then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if changed then update public.vehicles set serial_number=serial,version=version+case when (res->'data'->>'changed')::boolean then 0 else 1 end,updated_by=actor,updated_at=now() where business_id=biz and vehicles.id=id returning * into v;
  res:=jsonb_set(jsonb_set(res,'{data,entry}',to_jsonb(v)),'{data,changed}','true'::jsonb);
  insert into private.asset_metadata_events(business_id,asset_id,actor_id,before_serial,after_serial,version) values(biz,id,actor,before_serial,serial,v.version);
 end if;
 update private.business_receipts set result=res where business_id=biz and actor_id=actor and operation_type='edit_asset' and operation_key=op;return res;
end;$edit$;
do $permissions$ declare fn text;begin
 foreach fn in array array['complete_owner_setup','read_business_profile','change_business_sector','receive_asset_job','edit_asset_record'] loop
  execute format('revoke all on function public.%I(jsonb) from public,anon,service_role',fn);
  execute format('grant execute on function public.%I(jsonb) to authenticated',fn);
  execute format('alter function public.%I(jsonb) owner to work_tracking_business',fn);
 end loop;
end;$permissions$;
revoke create on schema public from work_tracking_business;revoke work_tracking_business from postgres;
-- Preserve invoker/RLS and exact existing search contract; add literal serial search.
do $search$ declare definition text;begin
 definition:=pg_get_functiondef('public.search_workshop_jobs(jsonb)'::regprocedure);
 if strpos(definition,'v.plate ilike pattern escape ''!''')=0 then raise exception 'Unexpected SQL25 search definition; stop';end if;
 definition:=replace(definition,'v.plate ilike pattern escape ''!''','v.plate ilike pattern escape ''!'' or v.serial_number ilike pattern escape ''!''');execute definition;
end;$search$;
do $verify$ begin
 if has_any_column_privilege('authenticated','public.businesses','INSERT') or has_any_column_privilege('authenticated','public.vehicles','UPDATE') or has_function_privilege('anon','public.complete_owner_setup(jsonb)','EXECUTE') or has_function_privilege('authenticated','private.complete_owner_setup(jsonb)','EXECUTE') or has_schema_privilege('work_tracking_business','auth','USAGE') or pg_has_role('postgres','work_tracking_business','SET') then raise exception 'SQL26 access boundary failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
select true as owner_setup_ready,true as repair_presets_ready,true as repair_assets_ready;
