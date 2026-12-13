-- SQL22: immutable preparations and observable client outcomes; never proof of delivery.
-- Run entire file once as postgres after SQL21 and SQL14. No outgoing messages.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.read_business_settings(jsonb)') is null or to_regclass('public.job_media') is null then raise exception 'Install SQL21 and SQL14 first';end if;
 if to_regclass('private.message_preparations') is not null or exists(select 1 from pg_roles where rolname='work_tracking_messages') then raise exception 'Messages already installed; never reinstall';end if;
end;$preflight$;
create table private.message_preparations(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,
 actor_user_id uuid not null references auth.users(id),operation_key uuid not null,request_hash text not null,
 phone text not null,content_text text not null,channel text not null check(channel in ('whatsapp','share','file')),
 artifact jsonb,created_at timestamptz not null default clock_timestamp(),
 foreign key(business_id,job_id) references public.jobs(business_id,id),unique(business_id,actor_user_id,operation_key)
);
create index message_preparations_history on private.message_preparations(business_id,job_id,created_at desc,id desc);
create table private.message_outcomes(
 preparation_id uuid primary key references private.message_preparations(id),business_id uuid not null references public.businesses(id),
 actor_user_id uuid not null references auth.users(id),outcome text not null check(outcome in ('opened','unconfirmed','cancelled','downloaded','failed')),
 occurred_at timestamptz not null default clock_timestamp()
);
create role work_tracking_messages nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_messages to postgres;
grant usage,create on schema public,private to work_tracking_messages;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_messages;
grant select on public.profiles,public.business_members,public.jobs,public.job_media,private.message_preparations,private.message_outcomes to work_tracking_messages;
grant insert on private.message_preparations,private.message_outcomes to work_tracking_messages;
create policy messages_profile on public.profiles for select to work_tracking_messages using(id=(select private.request_actor_id()));
create policy messages_member on public.business_members for select to work_tracking_messages using(user_id=(select private.request_actor_id()) and is_active);
create policy messages_job on public.jobs for select to work_tracking_messages using(exists(select 1 from public.business_members m where m.business_id=jobs.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy messages_media on public.job_media for select to work_tracking_messages using(exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
alter table private.message_preparations enable row level security;alter table private.message_outcomes enable row level security;
revoke all on private.message_preparations,private.message_outcomes from public,anon,authenticated,service_role;
create policy messages_preparations_read on private.message_preparations for select to work_tracking_messages using(exists(select 1 from public.business_members m where m.business_id=message_preparations.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy messages_preparations_insert on private.message_preparations for insert to work_tracking_messages with check(actor_user_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=message_preparations.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy messages_outcomes_read on private.message_outcomes for select to work_tracking_messages using(exists(select 1 from public.business_members m where m.business_id=message_outcomes.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy messages_outcomes_insert on private.message_outcomes for insert to work_tracking_messages with check(actor_user_id=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=message_outcomes.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));

create function private.message_scope(biz uuid,job uuid) returns uuid language plpgsql security invoker set search_path='' as $body$
declare actor uuid:=private.request_actor_id();begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 if not exists(select 1 from public.jobs where business_id=biz and id=job) then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 return actor;
end;$body$;
create function private.message_artifact(value jsonb,biz uuid,job uuid) returns jsonb language plpgsql security invoker set search_path='' as $body$
declare media uuid;m public.job_media%rowtype;page integer;total integer;begin
 if value='null'::jsonb then return null;end if;
 perform private.receive_object(value,array['name','mime','media_id','page','total_pages','content_text'],'artifact');
 if not(value ?& array['name','mime','media_id','page','total_pages','content_text']) or jsonb_typeof(value->'name') is distinct from 'string' or jsonb_typeof(value->'mime') is distinct from 'string' then raise exception using message='VALIDATION_ERROR';end if;
 if value->'media_id'='null'::jsonb then
  page:=private.item_integer(value->'page','page',0,999,true);total:=private.item_integer(value->'total_pages','total_pages',1,1000,true);
  if value->>'name'<>'resumen.png' or value->>'mime'<>'image/png' or page>=total or jsonb_typeof(value->'content_text')<>'string' or char_length(value->>'content_text')>10000 then raise exception using message='VALIDATION_ERROR';end if;
 else
  media:=private.receive_uuid(value->'media_id','media_id');select * into m from public.job_media where business_id=biz and job_id=job and id=media and state='ready';
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if value->>'name'<>(case when m.kind='photo' then 'avance.jpg' else 'avance.mp4' end) or value->>'mime'<>m.mime or value->'page'<>'null'::jsonb or value->'total_pages'<>'null'::jsonb or value->'content_text'<>'null'::jsonb then raise exception using message='VALIDATION_ERROR';end if;
 end if;return value;
end;$body$;
create function private.message_entry(p_entry private.message_preparations,include_content boolean) returns jsonb language sql security invoker set search_path='' as $body$
 select jsonb_build_object('id',p_entry.id,'business_id',p_entry.business_id,'job_id',p_entry.job_id,'actor_user_id',p_entry.actor_user_id,'created_at',p_entry.created_at,'channel',p_entry.channel,'phone',p_entry.phone,'outcome',coalesce(o.outcome,'prepared'),'outcome_at',o.occurred_at,'artifact',case when include_content then p_entry.artifact else p_entry.artifact-'content_text' end)
 ||case when include_content then jsonb_build_object('content_text',p_entry.content_text) else '{}'::jsonb end
 from (select 1) seed left join private.message_outcomes o on o.preparation_id=p_entry.id;
$body$;
revoke all on function private.message_scope(uuid,uuid),private.message_artifact(jsonb,uuid,uuid),private.message_entry(private.message_preparations,boolean) from public,anon,authenticated,service_role;
grant execute on function private.message_scope(uuid,uuid),private.message_artifact(jsonb,uuid,uuid),private.message_entry(private.message_preparations,boolean) to work_tracking_messages;

create function public.prepare_customer_message(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;op uuid;channel text;phone text;content text;artifact jsonb;hash text;row private.message_preparations%rowtype;begin
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','channel','phone','content_text','artifact'],'request');
 if not(p_request ?& array['business_id','job_id','operation_key','channel','phone','content_text','artifact']) then raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.message_scope(biz,job);
 channel:=p_request->>'channel';phone:=p_request->>'phone';content:=p_request->>'content_text';
 if jsonb_typeof(p_request->'channel')<>'string' or channel not in ('whatsapp','share','file') or jsonb_typeof(p_request->'phone')<>'string' or char_length(phone)>40 or jsonb_typeof(p_request->'content_text')<>'string' or char_length(content)>400000 or channel<>'file' and btrim(content)='' or channel='file' and phone<>'' then raise exception using message='VALIDATION_ERROR';end if;
 -- Validate immutable input before replay; current media readiness is checked only for a new preparation.
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,22));
 select * into row from private.message_preparations where business_id=biz and actor_user_id=actor and operation_key=op;
 if found then
  if row.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',private.message_entry(row,true));
 end if;
 artifact:=private.message_artifact(p_request->'artifact',biz,job);
 if (channel='file')<>(artifact is not null) then raise exception using message='VALIDATION_ERROR';end if;
 insert into private.message_preparations(business_id,job_id,actor_user_id,operation_key,request_hash,channel,phone,content_text,artifact) values(biz,job,actor,op,hash,channel,phone,content,artifact) returning * into row;
 return jsonb_build_object('ok',true,'replayed',false,'data',private.message_entry(row,true));
end;$body$;
create function public.record_customer_message_outcome(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;id uuid;outcome text;row private.message_preparations%rowtype;previous private.message_outcomes%rowtype;begin
 perform private.receive_object(p_request,array['business_id','job_id','preparation_id','outcome'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');id:=private.receive_uuid(p_request->'preparation_id','preparation_id');actor:=private.message_scope(biz,job);outcome:=p_request->>'outcome';
 if jsonb_typeof(p_request->'outcome') is distinct from 'string' or outcome not in ('opened','unconfirmed','cancelled','downloaded','failed') then raise exception using message='VALIDATION_ERROR';end if;
 select * into row from private.message_preparations where business_id=biz and job_id=job and message_preparations.id=id and actor_user_id=actor;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if outcome='opened' and row.channel<>'whatsapp' or outcome='downloaded' and row.channel<>'file' then raise exception using message='VALIDATION_ERROR';end if;
 perform pg_advisory_xact_lock(hashtextextended(id::text,23));select * into previous from private.message_outcomes where preparation_id=id;
 if found then
  if previous.outcome<>outcome then raise exception using message='IDEMPOTENCY_CONFLICT';end if;
  return jsonb_build_object('ok',true,'replayed',true,'data',private.message_entry(row,true));
 end if;
 insert into private.message_outcomes(preparation_id,business_id,actor_user_id,outcome) values(id,biz,actor,outcome);
 return jsonb_build_object('ok',true,'replayed',false,'data',private.message_entry(row,true));
end;$body$;
create function public.read_customer_messages(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;id uuid;cursor_at timestamptz;cursor_id uuid;rows jsonb;next jsonb;begin
 perform private.receive_object(p_request,array['business_id','job_id','preparation_id','cursor'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.message_scope(biz,job);
 if coalesce(p_request->'preparation_id','null'::jsonb)<>'null'::jsonb then
  id:=private.receive_uuid(p_request->'preparation_id','preparation_id');
  select private.message_entry(p,true) into rows from private.message_preparations p where business_id=biz and job_id=job and p.id=id;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;return jsonb_build_object('entry',rows);
 end if;
 if coalesce(p_request->'cursor','null'::jsonb)<>'null'::jsonb then
  perform private.receive_object(p_request->'cursor',array['at','id'],'cursor');cursor_id:=private.receive_uuid(p_request->'cursor'->'id','cursor_id');
  if jsonb_typeof(p_request->'cursor'->'at') is distinct from 'string' or (p_request->'cursor'->>'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then raise exception using message='VALIDATION_ERROR';end if;
  begin cursor_at:=(p_request->'cursor'->>'at')::timestamptz;exception when others then raise exception using message='VALIDATION_ERROR';end;
 end if;
 with page as (select p.* from private.message_preparations p where business_id=biz and job_id=job and (cursor_at is null or (p.created_at,p.id)<(cursor_at,cursor_id)) order by created_at desc,p.id desc limit 21),shown as (select * from page order by created_at desc,id desc limit 20)
 select coalesce((select jsonb_agg(private.message_entry(s,false) order by s.created_at desc,s.id desc) from shown s),'[]'::jsonb),case when (select count(*) from page)>20 then (select jsonb_build_object('at',s.created_at,'id',s.id) from shown s order by s.created_at,s.id limit 1) else null end into rows,next;
 return jsonb_build_object('items',rows,'next_cursor',next);
end;$body$;
alter function public.prepare_customer_message(jsonb) owner to work_tracking_messages;
alter function public.record_customer_message_outcome(jsonb) owner to work_tracking_messages;
alter function public.read_customer_messages(jsonb) owner to work_tracking_messages;
revoke all on function public.prepare_customer_message(jsonb),public.record_customer_message_outcome(jsonb),public.read_customer_messages(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.prepare_customer_message(jsonb),public.record_customer_message_outcome(jsonb),public.read_customer_messages(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_messages;revoke work_tracking_messages from postgres;
do $verify$ begin
 if not has_function_privilege('authenticated','public.prepare_customer_message(jsonb)','EXECUTE') or has_function_privilege('anon','public.prepare_customer_message(jsonb)','EXECUTE') or has_table_privilege('authenticated','private.message_preparations','SELECT') or pg_has_role('postgres','work_tracking_messages','SET') then raise exception 'Message privilege boundary failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
