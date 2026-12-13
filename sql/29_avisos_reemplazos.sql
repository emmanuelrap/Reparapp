-- SQL29: internal inbox, manual reminders and replacement lineage. Run once after SQL28.
-- No Auth configuration, cron, external delivery, changes to original charges or coverage approval.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('public.create_claim_intervention(jsonb)') is null then raise exception 'Run as postgres after SQL28';end if;
 if to_regclass('private.manual_reminders') is not null then raise exception 'Inbox already exists; never reinstall';end if;
end;$preflight$;
grant work_tracking_claims to postgres;
grant usage,create on schema public,private to work_tracking_claims;
grant select on public.businesses,public.job_events to work_tracking_claims;
create policy attention_business on public.businesses for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=businesses.id and m.user_id=(select private.request_actor_id()) and m.is_active));
create policy attention_events on public.job_events for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=job_events.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create table private.manual_reminders(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,
 title text not null check(length(title) between 1 and 200 and title=btrim(title)),scheduled_on date not null,
 done boolean not null default false,version integer not null default 1 check(version>0),created_by uuid not null references auth.users(id),updated_by uuid not null references auth.users(id),
 foreign key(business_id,job_id) references public.jobs(business_id,id),unique(business_id,id)
);
create index manual_reminders_business on private.manual_reminders(business_id,done,scheduled_on,id);
create table private.attention_controls(
 business_id uuid not null references public.businesses(id),notice_key text not null,fingerprint text not null,done boolean not null,
 scheduled_on date,version integer not null default 1 check(version>0),updated_by uuid not null references auth.users(id),primary key(business_id,notice_key,fingerprint)
);
create table private.material_replacements(
 business_id uuid not null,claim_id uuid not null,source_job_id uuid not null,source_item_id uuid not null,job_id uuid not null,item_id uuid not null,
 snapshot jsonb not null,created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 primary key(business_id,claim_id),unique(business_id,item_id),check(source_item_id<>item_id),check(source_job_id<>job_id),
 foreign key(business_id,claim_id) references private.warranty_claims(business_id,id),
 foreign key(business_id,source_job_id) references public.jobs(business_id,id),foreign key(business_id,job_id) references public.jobs(business_id,id),
 foreign key(business_id,source_item_id) references public.job_items(business_id,id),foreign key(business_id,item_id) references public.job_items(business_id,id)
);
create index material_replacements_source on private.material_replacements(business_id,source_job_id);
create table private.attention_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null,result jsonb not null,request jsonb not null,occurred_at timestamptz not null default now(),primary key(business_id,actor_user_id,operation_key)
);
do $tables$ declare t text;begin
 foreach t in array array['manual_reminders','attention_controls','material_replacements','attention_receipts'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on private.%I to work_tracking_claims',t);
  execute format('create policy attention_read on private.%I for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
  execute format('create policy attention_insert on private.%I for insert to work_tracking_claims with check(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
 foreach t in array array['manual_reminders','attention_controls'] loop
  execute format('grant update on private.%I to work_tracking_claims',t);
  execute format('create policy attention_update on private.%I for update to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(updated_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t,t);
 end loop;
end;$tables$;
create function private.attention_day(biz uuid) returns date language plpgsql security invoker set search_path='' as $body$
declare actor uuid:=private.request_actor_id();tz text;begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if not exists(select 1 from public.profiles where id=actor) or not exists(select 1 from public.business_members where business_id=biz and user_id=actor and is_active) then raise exception using message='ACCESS_DENIED';end if;
 select timezone into tz from public.businesses where id=biz;
 if tz is null then raise exception using message='ACCESS_DENIED';end if;return (now() at time zone tz)::date;
end;$body$;
revoke all on function private.attention_day(uuid) from public,anon,authenticated,service_role;grant execute on function private.attention_day(uuid) to work_tracking_claims;
create function private.attention_candidates(biz uuid) returns table(notice_key text,fingerprint text,job_id uuid,title text,kind text,scheduled_on date,revision integer) language sql security invoker set search_path='' as $body$
 with day as(select private.attention_day(biz) today), jobs as(
 select j.*,coalesce((select max(e.job_version) from public.job_events e where e.business_id=biz and e.job_id=j.id and e.event_type='job_details_updated' and e.data->>'action'='status_changed'),1) status_epoch from public.jobs j where j.business_id=biz
 ),auto as(
 select 'delivery:'||j.id as key,md5(j.planned_delivery_date::text) fp,j.id job,case when j.planned_delivery_date<day.today then 'Entrega estimada vencida' else 'Entrega estimada para hoy' end label,'delivery'::text kind,j.planned_delivery_date date from jobs j cross join day where j.status not in ('delivered','cancelled') and j.planned_delivery_date<=day.today
 union all select 'state:'||j.id,md5(j.status||j.status_epoch::text),j.id,case when j.status='blocked' then 'Trabajo detenido: revisar seguimiento' else 'Terminado: pendiente de entregar' end,'state',day.today from jobs j cross join day where j.status in ('blocked','completed')
 union all select 'claim:'||c.id,md5(c.version::text),c.job_id,'Reclamación: '||(c.snapshot->>'name'),'claim',day.today from private.warranty_claims c cross join day where c.business_id=biz and c.status in ('received','reviewing')
 )
 select a.key,a.fp,a.job,a.label,a.kind,coalesce(h.scheduled_on,a.date),coalesce(h.version,0) from auto a left join private.attention_controls h on h.business_id=biz and h.notice_key=a.key and h.fingerprint=a.fp where not coalesce(h.done,false)
 union all select 'manual:'||r.id,r.version::text,r.job_id,r.title,'manual',r.scheduled_on,r.version from private.manual_reminders r where r.business_id=biz and not r.done;
$body$;
revoke all on function private.attention_candidates(uuid) from public,anon,authenticated,service_role;grant execute on function private.attention_candidates(uuid) to work_tracking_claims;
create function public.read_attention_inbox(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;day date;after_key text;result jsonb;begin
 perform private.receive_object(p_request,array['business_id','after_key'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');day:=private.attention_day(biz);after_key:=private.receive_text(p_request->'after_key','after_key',100);
 with candidates as(select * from private.attention_candidates(biz) where after_key is null or notice_key collate "C">after_key collate "C" order by notice_key collate "C" limit 51),page as(select *,row_number() over(order by notice_key collate "C") rn from candidates)
 select jsonb_build_object('business_id',biz,'day',day,'entries',coalesce((select jsonb_agg(to_jsonb(p)-'rn' order by notice_key collate "C") from page p where rn<=50),'[]'::jsonb),'next_key',case when (select count(*) from page)>50 then (select notice_key from page where rn=50) else null end) into result;return result;
end;$body$;
create function public.write_attention(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;op uuid;action text;key text;fp text;expected integer;day date;date date;label text;hash text;prior private.attention_receipts%rowtype;candidate record;result jsonb;id uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','action','notice_key','fingerprint','expected_revision','title','scheduled_on'],'request');
 if (select count(*) from jsonb_object_keys(p_request))<>9 then raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.claim_scope(biz,job);day:=private.attention_day(biz);
 action:=p_request->>'action';key:=private.receive_text(p_request->'notice_key','notice_key',100);fp:=private.receive_text(p_request->'fingerprint','fingerprint',100);label:=private.receive_text(p_request->'title','title',200);
 if action is null or action not in ('create','done','snooze') then raise exception using message='VALIDATION_ERROR';end if;
 if p_request->'scheduled_on'<>'null'::jsonb then
  begin date:=(p_request->>'scheduled_on')::date;if to_char(date,'YYYY-MM-DD') is distinct from p_request->>'scheduled_on' then raise exception using message='VALIDATION_ERROR';end if;exception when invalid_datetime_format or datetime_field_overflow then raise exception using message='VALIDATION_ERROR';end;
 end if;
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,30));
 select * into prior from private.attention_receipts r where r.business_id=biz and r.actor_user_id=actor and r.operation_key=op;
 if found then if prior.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',prior.result);end if;
 -- Replay remains valid on a later date; only a new operation must use a current date.
 if date<day or date>day+3650 then raise exception using message='VALIDATION_ERROR';end if;
 if action='create' then
  if key is not null or fp is not null or p_request->'expected_revision'<>'null'::jsonb or label is null or date is null then raise exception using message='VALIDATION_ERROR';end if;
  perform pg_advisory_xact_lock(hashtextextended(biz::text,31));
  if (select count(*) from private.manual_reminders where business_id=biz and not done)>=500 then raise exception using message='REMINDER_LIMIT';end if;
  insert into private.manual_reminders(business_id,job_id,title,scheduled_on,created_by,updated_by) values(biz,job,label,date,actor,actor) returning manual_reminders.id into id;
  key:='manual:'||id;
 else
  if key is null or fp is null or label is not null or jsonb_typeof(p_request->'expected_revision') is distinct from 'number' or (p_request->>'expected_revision')!~'^[0-9]{1,9}$' or action='done' and date is not null or action='snooze' and (date is null or date<=day) then raise exception using message='VALIDATION_ERROR';end if;
  expected:=(p_request->>'expected_revision')::integer;perform pg_advisory_xact_lock(hashtextextended(biz::text||key,32));
  select * into candidate from private.attention_candidates(biz) a where a.notice_key=key and a.job_id=job;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if candidate.fingerprint<>fp or candidate.revision<>expected then raise exception using message='VERSION_CONFLICT';end if;
  if candidate.kind='manual' then
   update private.manual_reminders set done=action='done',scheduled_on=coalesce(date,scheduled_on),version=version+1,updated_by=actor where business_id=biz and manual_reminders.id=substring(key from 8)::uuid;
  else
   insert into private.attention_controls(business_id,notice_key,fingerprint,done,scheduled_on,updated_by) values(biz,key,fp,action='done',date,actor)
   on conflict(business_id,notice_key,fingerprint) do update set done=excluded.done,scheduled_on=excluded.scheduled_on,version=attention_controls.version+1,updated_by=actor;
  end if;
 end if;
 result:=jsonb_build_object('business_id',biz,'job_id',job,'notice_key',key,'action',action,'actor_id',actor);
 insert into private.attention_receipts(business_id,actor_user_id,operation_key,request_hash,result,request) values(biz,actor,op,hash,result,p_request);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;
create function public.read_material_replacements(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;job uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.claim_scope(biz,job);
 return jsonb_build_object('entries',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at,r.claim_id) from private.material_replacements r where r.business_id=biz and (r.job_id=job or r.source_job_id=job)),'[]'::jsonb));
end;$body$;
create function public.link_material_replacement(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;claim uuid;item uuid;op uuid;hash text;prior private.attention_receipts%rowtype;link private.claim_interventions%rowtype;original private.warranty_claims%rowtype;replacement public.job_items%rowtype;result jsonb;row private.material_replacements%rowtype;begin
 perform private.receive_object(p_request,array['business_id','job_id','claim_id','item_id','operation_key'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');claim:=private.receive_uuid(p_request->'claim_id','claim_id');item:=private.receive_uuid(p_request->'item_id','item_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.claim_scope(biz,job);
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,30));
 select * into prior from private.attention_receipts r where r.business_id=biz and r.actor_user_id=actor and r.operation_key=op;
 if found then if prior.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',prior.result);end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text||claim::text,33));
 select * into link from private.claim_interventions i where i.business_id=biz and i.claim_id=claim and i.job_id=job;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 select * into original from private.warranty_claims c where c.business_id=biz and c.id=claim;
 -- Snapshot the committed concept without granting this role write/row-lock privileges.
 select * into replacement from public.job_items i where i.business_id=biz and i.job_id=job and i.id=item;
 if not found or replacement.kind<>'material' or original.snapshot->>'kind'<>'material' then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if exists(select 1 from private.material_replacements r where r.business_id=biz and (r.claim_id=claim or r.item_id=item)) then raise exception using message='REPLACEMENT_EXISTS';end if;
 insert into private.material_replacements(business_id,claim_id,source_job_id,source_item_id,job_id,item_id,snapshot,created_by)
 values(biz,claim,link.source_job_id,original.item_id,job,item,jsonb_build_object('original',original.snapshot,'replacement',jsonb_build_object('name',replacement.name,'store',replacement.store_name,'purchased_on',replacement.purchased_on,'months',replacement.warranty_months,'coverage',replacement.warranty_coverage,'exclusions',replacement.warranty_exclusions,'item_version',replacement.item_version)),actor) returning * into row;
 result:=to_jsonb(row);insert into private.attention_receipts(business_id,actor_user_id,operation_key,request_hash,result,request) values(biz,actor,op,hash,result,p_request);return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;
do $functions$ declare f text;begin
 foreach f in array array['read_attention_inbox','write_attention','read_material_replacements','link_material_replacement'] loop
  execute format('revoke all on function public.%I(jsonb) from public,anon,authenticated,service_role',f);
  execute format('grant execute on function public.%I(jsonb) to authenticated',f);
  execute format('alter function public.%I(jsonb) owner to work_tracking_claims',f);
 end loop;
end;$functions$;
revoke create on schema public,private from work_tracking_claims;revoke work_tracking_claims from postgres;
do $boundary$ declare f text;t text;begin
 foreach f in array array['read_attention_inbox','write_attention','read_material_replacements','link_material_replacement'] loop
  if not has_function_privilege('authenticated',format('public.%I(jsonb)',f),'EXECUTE') or has_function_privilege('anon',format('public.%I(jsonb)',f),'EXECUTE') then raise exception 'Inbox function boundary failed';end if;
 end loop;
 foreach t in array array['manual_reminders','attention_controls','material_replacements','attention_receipts'] loop
  if has_table_privilege('authenticated',format('private.%I',t),'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon',format('private.%I',t),'SELECT,INSERT,UPDATE,DELETE') or not (select relrowsecurity from pg_class where oid=format('private.%I',t)::regclass) then raise exception 'Inbox table boundary failed';end if;
 end loop;
end;$boundary$;
notify pgrst,'reload schema';commit;
select true as attention_inbox_ready,true as material_replacements_ready;
