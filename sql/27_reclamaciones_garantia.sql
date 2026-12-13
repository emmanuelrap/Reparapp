-- SQL27: warranty claim intake, review and owner resolution. Run complete once after SQL11.
-- Does not change jobs, payments, warranty conditions or supplier decisions.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ declare t text;begin
 if current_user<>'postgres' or to_regprocedure('public.update_job_followup(jsonb)') is null then raise exception 'Run as postgres after SQL11';end if;
 if to_regclass('private.warranty_claims') is not null or exists(select 1 from pg_roles where rolname='work_tracking_claims') then raise exception 'Warranty claims already exist; never reinstall';end if;
 foreach t in array array['public.profiles','public.business_members','public.jobs','public.job_items'] loop
  if not coalesce((select relrowsecurity from pg_class where oid=to_regclass(t)),false) then raise exception 'Protected prerequisite required: %',t;end if;
 end loop;
end;$preflight$;
create role work_tracking_claims nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_claims to postgres;
grant usage,create on schema public,private to work_tracking_claims;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.receive_text(jsonb,text,integer,boolean) to work_tracking_claims;
grant select on public.profiles,public.business_members,public.jobs,public.job_items to work_tracking_claims;
create policy claims_profile on public.profiles for select to work_tracking_claims using(id=(select private.request_actor_id()));
create policy claims_member on public.business_members for select to work_tracking_claims using(user_id=(select private.request_actor_id()) and is_active);
do $policies$ declare t text;begin
 foreach t in array array['jobs','job_items'] loop
  execute format('create policy claims_read on public.%I for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
end;$policies$;
create table private.warranty_claims(
 id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,item_id uuid not null,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),problem text not null check(length(problem) between 1 and 2000 and problem=btrim(problem)),
 status text not null check(status in ('received','reviewing','resolved','rejected')),
 resolution text check(length(resolution) between 1 and 2000),version integer not null default 1 check(version>0),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),updated_by uuid not null references auth.users(id),updated_at timestamptz not null default now(),
 foreign key(business_id,job_id) references public.jobs(business_id,id),foreign key(business_id,item_id) references public.job_items(business_id,id),unique(business_id,id),
 check((status in ('received','reviewing') and resolution is null) or (status in ('resolved','rejected') and resolution is not null))
);
create index warranty_claims_job on private.warranty_claims(business_id,job_id,created_at,id);
create table private.warranty_claim_events(
 claim_id uuid not null references private.warranty_claims(id),business_id uuid not null,version integer not null,
 actor_user_id uuid not null references auth.users(id),occurred_at timestamptz not null default now(),before_state jsonb,after_state jsonb not null,
 primary key(claim_id,version),foreign key(business_id,claim_id) references private.warranty_claims(business_id,id)
);
create table private.warranty_claim_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key)
);
do $tables$ declare t text;begin
 foreach t in array array['warranty_claims','warranty_claim_events','warranty_claim_receipts'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on private.%I to work_tracking_claims',t);
  execute format('create policy claims_read on private.%I for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
  execute format('create policy claims_insert on private.%I for insert to work_tracking_claims with check(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
end;$tables$;
grant update(status,resolution,version,updated_by,updated_at) on private.warranty_claims to work_tracking_claims;
create policy claims_update on private.warranty_claims for update to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=warranty_claims.business_id and m.user_id=(select private.request_actor_id()) and m.is_active)) with check(updated_by=(select private.request_actor_id()) and exists(select 1 from public.business_members m where m.business_id=warranty_claims.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create function private.claim_scope(biz uuid,job uuid) returns uuid language plpgsql security invoker set search_path='' as $body$
declare actor uuid:=private.request_actor_id();begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 if not exists(select 1 from public.profiles p where p.id=actor) or not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active) then raise exception using message='ACCESS_DENIED';end if;
 if not exists(select 1 from public.jobs j where j.business_id=biz and j.id=job) then raise exception using message='REFERENCE_UNAVAILABLE';end if;return actor;
end;$body$;
revoke all on function private.claim_scope(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.claim_scope(uuid,uuid) to work_tracking_claims;
create function public.read_warranty_claims(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;job uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.claim_scope(biz,job);
 return jsonb_build_object('entries',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at,c.id) from private.warranty_claims c where c.business_id=biz and c.job_id=job),'[]'::jsonb));
end;$body$;
create function public.write_warranty_claim(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;op uuid;claim uuid;item uuid;action text;state text;reason text;expected integer;hash text;prior private.warranty_claim_receipts%rowtype;row private.warranty_claims%rowtype;before_row jsonb;snap jsonb;result jsonb;begin
 perform private.receive_object(p_request,array['business_id','job_id','operation_key','action','claim_id','item_id','expected_version','problem','status','resolution'],'request');
 if not p_request ?& array['business_id','job_id','operation_key','action','claim_id','item_id','expected_version','problem','status','resolution'] then raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.claim_scope(biz,job);
 action:=p_request->>'action';state:=p_request->>'status';hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 if action not in ('create','transition') or action is null then raise exception using message='VALIDATION_ERROR';end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,27));
 select * into prior from private.warranty_claim_receipts r where r.business_id=biz and r.actor_user_id=actor and r.operation_key=op;
 if found then if prior.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',prior.result);end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text||job::text,28));
 if action='create' then
  if p_request->'claim_id'<>'null'::jsonb or p_request->'expected_version'<>'null'::jsonb or p_request->'resolution'<>'null'::jsonb or state is distinct from 'received' then raise exception using message='VALIDATION_ERROR';end if;
  item:=private.receive_uuid(p_request->'item_id','item_id');reason:=private.receive_text(p_request->'problem','problem',2000,true);
  if (select count(*) from private.warranty_claims c where c.business_id=biz and c.job_id=job)>=100 then raise exception using message='CLAIM_LIMIT';end if;
  select jsonb_build_object('name',i.name,'kind',i.kind,'item_version',i.item_version,'months',i.warranty_months,'coverage',i.warranty_coverage,'exclusions',i.warranty_exclusions,'store',i.store_name,'started_on',case when i.kind='material' then i.purchased_on when i.service_status='performed' then j.delivered_on else null end) into snap from public.job_items i join public.jobs j on j.business_id=i.business_id and j.id=i.job_id where i.business_id=biz and i.job_id=job and i.id=item;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  insert into private.warranty_claims(business_id,job_id,item_id,snapshot,problem,status,created_by,updated_by) values(biz,job,item,snap,reason,'received',actor,actor) returning * into row;
 else
  claim:=private.receive_uuid(p_request->'claim_id','claim_id');
  if p_request->'item_id'<>'null'::jsonb or p_request->'problem'<>'null'::jsonb or jsonb_typeof(p_request->'expected_version') is distinct from 'number' or (p_request->>'expected_version')!~'^[1-9][0-9]{0,8}$' or state not in ('reviewing','resolved','rejected') or state is null then raise exception using message='VALIDATION_ERROR';end if;
  expected:=(p_request->>'expected_version')::integer;reason:=private.receive_text(p_request->'resolution','resolution',2000,state in ('resolved','rejected'));
  if state='reviewing' and reason is not null then raise exception using message='VALIDATION_ERROR';end if;
  if state in ('resolved','rejected') and not exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=actor and m.is_active and m.role='owner') then raise exception using message='ACCESS_DENIED';end if;
  select * into row from private.warranty_claims c where c.business_id=biz and c.job_id=job and c.id=claim for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
  if row.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
  if row.status not in ('received','reviewing') or (row.status='reviewing' and state='reviewing') then raise exception using message='INVALID_TRANSITION';end if;
  before_row:=to_jsonb(row);
  update private.warranty_claims c set status=state,resolution=reason,version=c.version+1,updated_by=actor,updated_at=clock_timestamp() where c.id=claim returning * into row;
 end if;
 result:=to_jsonb(row);
 insert into private.warranty_claim_events(claim_id,business_id,version,actor_user_id,before_state,after_state) values(row.id,biz,row.version,actor,before_row,result);
 insert into private.warranty_claim_receipts(business_id,actor_user_id,operation_key,request_hash,result) values(biz,actor,op,hash,result);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;
alter function public.read_warranty_claims(jsonb) owner to work_tracking_claims;alter function public.write_warranty_claim(jsonb) owner to work_tracking_claims;
revoke all on function public.read_warranty_claims(jsonb),public.write_warranty_claim(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_warranty_claims(jsonb),public.write_warranty_claim(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_claims;revoke work_tracking_claims from postgres;
notify pgrst,'reload schema';commit;
select true as warranty_claims_ready;
