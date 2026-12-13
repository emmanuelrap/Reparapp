-- SQL20: private vehicle cover references existing ready job photos.
-- Requires SQL19 and SQL14. Run the entire file once as postgres.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.edit_customer_record(jsonb)') is null or to_regclass('public.job_media') is null then raise exception 'Install SQL19 and SQL14 first';end if;
 if to_regclass('private.vehicle_covers') is not null or exists(select 1 from pg_roles where rolname='work_tracking_covers') then raise exception 'Covers already installed; never reinstall';end if;
end;$preflight$;
create unique index job_media_business_id_unique on public.job_media(business_id,id);
create table private.vehicle_covers(business_id uuid not null,vehicle_id uuid not null,media_id uuid,version integer not null check(version>0),updated_by uuid not null references auth.users(id),updated_at timestamptz not null default now(),primary key(business_id,vehicle_id),foreign key(business_id,vehicle_id) references public.vehicles(business_id,id),foreign key(business_id,media_id) references public.job_media(business_id,id));
create table private.cover_receipts(business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key));
create table private.cover_events(id uuid primary key default gen_random_uuid(),business_id uuid not null,vehicle_id uuid not null,version integer not null,media_id uuid,previous_media_id uuid,actor_user_id uuid not null references auth.users(id),occurred_at timestamptz not null default now(),foreign key(business_id,vehicle_id) references public.vehicles(business_id,id),unique(business_id,vehicle_id,version));
create role work_tracking_covers nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_covers to postgres;
grant usage,create on schema public,private to work_tracking_covers;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_text(jsonb,text,integer,boolean),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_covers;
grant select on public.profiles,public.business_members,public.vehicles,public.job_vehicle_details,public.job_media,private.vehicle_covers,private.cover_receipts to work_tracking_covers;
grant insert on private.vehicle_covers,private.cover_receipts,private.cover_events to work_tracking_covers;
grant update(media_id,version,updated_by,updated_at) on private.vehicle_covers to work_tracking_covers;
grant update(result) on private.cover_receipts to work_tracking_covers;
create policy cover_profile on public.profiles for select to work_tracking_covers using(id=(select private.request_actor_id()));
create policy cover_member on public.business_members for select to work_tracking_covers using(user_id=(select private.request_actor_id()) and is_active);
alter table private.vehicle_covers enable row level security;revoke all on private.vehicle_covers from public,anon,authenticated,service_role;
alter table private.cover_receipts enable row level security;revoke all on private.cover_receipts from public,anon,authenticated,service_role;
alter table private.cover_events enable row level security;revoke all on private.cover_events from public,anon,authenticated,service_role;
create policy covers_vehicles_select on public.vehicles for select to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=vehicles.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_job_vehicle_details_select on public.job_vehicle_details for select to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=job_vehicle_details.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_job_media_select on public.job_media for select to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_vehicle_covers_select on private.vehicle_covers for select to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=vehicle_covers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_vehicle_covers_insert on private.vehicle_covers for insert to work_tracking_covers  with check(exists(select 1 from public.business_members m where m.business_id=vehicle_covers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_vehicle_covers_update on private.vehicle_covers for update to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=vehicle_covers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id()))) with check(exists(select 1 from public.business_members m where m.business_id=vehicle_covers.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())));
create policy covers_cover_receipts_select on private.cover_receipts for select to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=cover_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy covers_cover_receipts_insert on private.cover_receipts for insert to work_tracking_covers  with check(exists(select 1 from public.business_members m where m.business_id=cover_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy covers_cover_receipts_update on private.cover_receipts for update to work_tracking_covers using(exists(select 1 from public.business_members m where m.business_id=cover_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id())) with check(exists(select 1 from public.business_members m where m.business_id=cover_receipts.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));
create policy covers_cover_events_insert on private.cover_events for insert to work_tracking_covers  with check(exists(select 1 from public.business_members m where m.business_id=cover_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active) and exists(select 1 from public.profiles p where p.id=(select private.request_actor_id())) and actor_user_id=(select private.request_actor_id()));

create function public.read_vehicle_covers(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;ids uuid[];items jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','vehicle_ids'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 if jsonb_typeof(p_request->'vehicle_ids') is distinct from 'array' or jsonb_array_length(p_request->'vehicle_ids')>50 then raise exception using message='VALIDATION_ERROR';end if;
 select coalesce(array_agg(private.receive_uuid(value,'vehicle_id')),'{}'::uuid[]) into ids from jsonb_array_elements(p_request->'vehicle_ids');
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if (select count(distinct id) from public.vehicles where business_id=biz and id=any(ids))<>(select count(distinct x) from unnest(ids) x) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 select coalesce(jsonb_agg(jsonb_build_object('business_id',biz,'vehicle_id',v.id,'version',coalesce(c.version,0),'media',case when m.state='ready' and m.kind='photo' and exists(select 1 from public.job_vehicle_details d where d.business_id=biz and d.job_id=m.job_id and d.vehicle_id=v.id) then to_jsonb(m) else null end) order by v.id),'[]') into items
 from public.vehicles v left join private.vehicle_covers c on c.business_id=biz and c.vehicle_id=v.id left join public.job_media m on m.business_id=biz and m.id=c.media_id where v.business_id=biz and v.id=any(ids);
 return jsonb_build_object('business_id',biz,'items',items);
end;$body$;
create function public.read_vehicle_photos(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();biz uuid;veh uuid;cursor_date timestamptz;cursor_id uuid;items jsonb;last jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','vehicle_id','cursor'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');veh:=private.receive_uuid(p_request->'vehicle_id','vehicle_id');
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if not exists(select 1 from public.vehicles where business_id=biz and id=veh and archived_at is null) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if p_request->>'cursor' is not null then
  perform private.receive_object(p_request->'cursor',array['id','created_at'],'cursor');cursor_id:=private.receive_uuid(p_request->'cursor'->'id','cursor.id');cursor_date:=private.receive_text(p_request->'cursor'->'created_at','cursor.created_at',64,true)::timestamptz;
 end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc,t.id desc),'[]') into items from (select m.* from public.job_media m join public.job_vehicle_details d on d.business_id=m.business_id and d.job_id=m.job_id where m.business_id=biz and d.vehicle_id=veh and m.kind='photo' and m.state='ready' and (cursor_date is null or (m.created_at,m.id)<(cursor_date,cursor_id)) order by m.created_at desc,m.id desc limit 21) t;
 if jsonb_array_length(items)>20 then last:=items->19;items:=items-20;end if;
 return jsonb_build_object('business_id',biz,'vehicle_id',veh,'items',items,'next_cursor',case when last is null then null else jsonb_build_object('id',last->>'id','created_at',last->>'created_at') end);
end;$body$;
create function public.write_vehicle_cover(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();biz uuid;veh uuid;op uuid;media uuid;expected integer;r jsonb;hash text;receipt private.cover_receipts%rowtype;row private.vehicle_covers%rowtype;reserved integer;changed boolean;previous uuid;res jsonb;
begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 perform private.receive_object(p_request,array['business_id','vehicle_id','operation_key','media_id','expected_version'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');veh:=private.receive_uuid(p_request->'vehicle_id','vehicle_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');expected:=private.item_integer(p_request->'expected_version','expected_version',0,2147483646,true);
 if not(p_request ? 'media_id') then raise exception using message='VALIDATION_ERROR';end if;
 if p_request->>'media_id' is not null then media:=private.receive_uuid(p_request->'media_id','media_id');end if;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 r:=jsonb_build_object('business_id',biz,'vehicle_id',veh,'operation_key',op,'media_id',media,'expected_version',expected);hash:=encode(sha256(convert_to(r::text,'UTF8')),'hex');
 insert into private.cover_receipts values(biz,actor,op,hash,'{}') on conflict do nothing;get diagnostics reserved=row_count;
 select * into receipt from private.cover_receipts where business_id=biz and actor_user_id=actor and operation_key=op for update;
 if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
 if reserved=0 then return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text||':'||veh::text,20));
 if not exists(select 1 from public.vehicles where business_id=biz and id=veh and archived_at is null) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if media is not null and not exists(select 1 from public.job_media m join public.job_vehicle_details d on d.business_id=m.business_id and d.job_id=m.job_id where m.business_id=biz and m.id=media and m.kind='photo' and m.state='ready' and d.vehicle_id=veh) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 select * into row from private.vehicle_covers where business_id=biz and vehicle_id=veh;
 if coalesce(row.version,0)<>expected then raise exception using message='VERSION_CONFLICT';end if;
 previous:=row.media_id;changed:=previous is distinct from media;
 if changed then
  insert into private.vehicle_covers values(biz,veh,media,1,actor,now()) on conflict(business_id,vehicle_id) do update set media_id=excluded.media_id,version=vehicle_covers.version+1,updated_by=actor,updated_at=now() returning * into row;
  insert into private.cover_events(business_id,vehicle_id,version,media_id,previous_media_id,actor_user_id) values(biz,veh,row.version,media,previous,actor);
 end if;
 res:=jsonb_build_object('business_id',biz,'vehicle_id',veh,'media_id',media,'version',coalesce(row.version,0),'changed',changed);
 update private.cover_receipts set result=res where business_id=biz and actor_user_id=actor and operation_key=op;
 return jsonb_build_object('ok',true,'replayed',false,'data',res);
end;$body$;
revoke all on function public.read_vehicle_covers(jsonb) from public,anon,authenticated,service_role;grant execute on function public.read_vehicle_covers(jsonb) to authenticated;alter function public.read_vehicle_covers(jsonb) owner to work_tracking_covers;
revoke all on function public.read_vehicle_photos(jsonb) from public,anon,authenticated,service_role;grant execute on function public.read_vehicle_photos(jsonb) to authenticated;alter function public.read_vehicle_photos(jsonb) owner to work_tracking_covers;
revoke all on function public.write_vehicle_cover(jsonb) from public,anon,authenticated,service_role;grant execute on function public.write_vehicle_cover(jsonb) to authenticated;alter function public.write_vehicle_cover(jsonb) owner to work_tracking_covers;
revoke create on schema public,private from work_tracking_covers;revoke work_tracking_covers from postgres;
commit;
notify pgrst,'reload schema';
select has_function_privilege('authenticated','public.write_vehicle_cover(jsonb)','EXECUTE') as authenticated_cover_write,has_function_privilege('anon','public.write_vehicle_cover(jsonb)','EXECUTE') as anon_cover_write,has_table_privilege('authenticated','private.vehicle_covers','INSERT,UPDATE,DELETE') as direct_cover_write;
