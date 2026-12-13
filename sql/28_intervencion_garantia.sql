-- SQL28: one related intervention per claim, without changing the original job.
-- Run complete once after SQL27. No automatic approval, charges or supplier decision.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' or to_regprocedure('private.claim_scope(uuid,uuid)') is null or to_regprocedure('public.receive_job(jsonb)') is null then raise exception 'Run as postgres after SQL27';end if;
 if to_regclass('private.claim_interventions') is not null then raise exception 'Claim interventions already exist; never reinstall';end if;
end;$preflight$;
grant work_tracking_claims,work_tracking_receiver to postgres;
grant usage,create on schema public,private to work_tracking_claims;
set local role work_tracking_receiver;
grant execute on function public.receive_job(jsonb) to work_tracking_claims;
set local role postgres;
grant select on public.job_vehicle_details to work_tracking_claims;
create policy claims_intervention_asset on public.job_vehicle_details for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=job_vehicle_details.business_id and m.user_id=(select private.request_actor_id()) and m.is_active));
create table private.claim_interventions(
 business_id uuid not null,claim_id uuid not null,source_job_id uuid not null,job_id uuid not null,
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 primary key(business_id,claim_id),unique(business_id,job_id),check(source_job_id<>job_id),
 foreign key(business_id,claim_id) references private.warranty_claims(business_id,id),
 foreign key(business_id,source_job_id) references public.jobs(business_id,id),
 foreign key(business_id,job_id) references public.jobs(business_id,id)
);
create index claim_interventions_source on private.claim_interventions(business_id,source_job_id);
create table private.claim_intervention_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null,result jsonb not null,primary key(business_id,actor_user_id,operation_key)
);
do $tables$ declare t text;begin
 foreach t in array array['claim_interventions','claim_intervention_receipts'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  execute format('grant select,insert on private.%I to work_tracking_claims',t);
  execute format('create policy intervention_read on private.%I for select to work_tracking_claims using(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
  execute format('create policy intervention_insert on private.%I for insert to work_tracking_claims with check(exists(select 1 from public.business_members m where m.business_id=%I.business_id and m.user_id=(select private.request_actor_id()) and m.is_active))',t,t);
 end loop;
end;$tables$;
create function public.read_claim_interventions(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;job uuid;begin
 perform private.receive_object(p_request,array['business_id','job_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');perform private.claim_scope(biz,job);
 return jsonb_build_object('entries',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at,i.claim_id) from private.claim_interventions i where i.business_id=biz and (i.source_job_id=job or i.job_id=job)),'[]'::jsonb));
end;$body$;
create function public.create_claim_intervention(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;job uuid;actor uuid;op uuid;claim uuid;expected integer;hash text;prior private.claim_intervention_receipts%rowtype;row private.warranty_claims%rowtype;link private.claim_interventions%rowtype;customer uuid;vehicle uuid;res jsonb;result jsonb;begin
 perform private.receive_object(p_request,array['business_id','job_id','claim_id','expected_version','operation_key'],'request');
 biz:=private.receive_uuid(p_request->'business_id','business_id');job:=private.receive_uuid(p_request->'job_id','job_id');claim:=private.receive_uuid(p_request->'claim_id','claim_id');op:=private.receive_uuid(p_request->'operation_key','operation_key');actor:=private.claim_scope(biz,job);
 if jsonb_typeof(p_request->'expected_version') is distinct from 'number' or (p_request->>'expected_version')!~'^[1-9][0-9]{0,8}$' then raise exception using message='VALIDATION_ERROR';end if;
 expected:=(p_request->>'expected_version')::integer;hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(biz::text||actor::text||op::text,29));
 select * into prior from private.claim_intervention_receipts r where r.business_id=biz and r.actor_user_id=actor and r.operation_key=op;
 if found then if prior.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',prior.result);end if;
 -- Same lock as claim transitions; an old resolution/version cannot create a new intervention.
 perform pg_advisory_xact_lock(hashtextextended(biz::text||job::text,28));
 select * into row from private.warranty_claims c where c.business_id=biz and c.job_id=job and c.id=claim for update;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 if exists(select 1 from private.claim_interventions i where i.business_id=biz and i.claim_id=claim) then raise exception using message='INTERVENTION_EXISTS';end if;
 if row.version<>expected then raise exception using message='VERSION_CONFLICT';end if;
 if row.status not in ('received','reviewing') then raise exception using message='INVALID_TRANSITION';end if;
 select j.customer_id,d.vehicle_id into customer,vehicle from public.jobs j join public.job_vehicle_details d on d.business_id=j.business_id and d.job_id=j.id where j.business_id=biz and j.id=job;
 if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;
 -- Fresh nested receipt key: do not collide with an unrelated reception using the outer key.
 res:=public.receive_job(jsonb_build_object('business_id',biz,'operation_key',gen_random_uuid(),'customer',jsonb_build_object('mode','existing','id',customer),'vehicle',jsonb_build_object('mode','existing','id',vehicle),'intake_reason',row.problem));
 insert into private.claim_interventions(business_id,claim_id,source_job_id,job_id,created_by) values(biz,claim,job,(res->'data'->>'job_id')::uuid,actor) returning * into link;
 result:=to_jsonb(link);
 insert into private.claim_intervention_receipts(business_id,actor_user_id,operation_key,request_hash,result) values(biz,actor,op,hash,result);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;
alter function public.read_claim_interventions(jsonb) owner to work_tracking_claims;
alter function public.create_claim_intervention(jsonb) owner to work_tracking_claims;
revoke all on function public.read_claim_interventions(jsonb),public.create_claim_intervention(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_claim_interventions(jsonb),public.create_claim_intervention(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_claims;
revoke work_tracking_claims,work_tracking_receiver from postgres;
notify pgrst,'reload schema';commit;
select true as claim_interventions_ready;
