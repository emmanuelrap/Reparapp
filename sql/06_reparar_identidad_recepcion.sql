-- Incremental repair after 05: no grants or changes in managed auth schema.
-- Run the entire file as postgres. Existing jobs, receipts and operation keys are preserved.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $preflight$
declare f record;
begin
  if current_user <> 'postgres' then raise exception 'Run as postgres; no changes applied.'; end if;
  select p.* into f from pg_catalog.pg_proc p where p.oid=pg_catalog.to_regprocedure('public.receive_job(jsonb)');
  if not found or f.proowner <> 'work_tracking_receiver'::regrole or not f.prosecdef
    or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.replace(pg_catalog.replace(f.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex') <> 'f4663bbf21fe086e45d6cf6cd1443065e8cb510bae5e3f5fec655f549aa29714' then
    raise exception 'Expected unmodified reception 05 not found. Stop; no changes applied.';
  end if;
  if pg_catalog.to_regprocedure('private.request_actor_id()') is not null then
    raise exception 'Identity repair already exists. Stop and review; no replacement performed.';
  end if;
  if pg_catalog.pg_has_role(current_user,'work_tracking_receiver','SET') then
    raise exception 'Unexpected installer membership. Stop and review.';
  end if;
  if (select count(*) from pg_catalog.pg_policy where 'work_tracking_receiver'::regrole=any(polroles)) <> 16 then
    raise exception 'Expected sixteen receiver policies; no changes applied.';
  end if;
end;
$preflight$;

-- Read only the subject of the JWT verified by PostgREST, never request JSON or metadata.
-- Equivalent to auth.uid() without resolving the managed auth schema.
create function private.request_actor_id() returns uuid
language sql stable security invoker set search_path = '' as $identity$
  select coalesce(
    nullif(pg_catalog.current_setting('request.jwt.claim.sub',true),''),
    nullif(pg_catalog.current_setting('request.jwt.claims',true),'')::jsonb ->> 'sub'
  )::uuid;
$identity$;
revoke all on function private.request_actor_id() from public, anon, authenticated, service_role;
grant execute on function private.request_actor_id() to work_tracking_receiver;

-- Temporary ownership access; rollback preserves the prior grants on any failure.
grant work_tracking_receiver to postgres;
do $repair$
declare definition text; p record; command text;
begin
  definition := pg_catalog.pg_get_functiondef('public.receive_job(jsonb)'::regprocedure);
  if pg_catalog.strpos(definition,'auth.uid()') = 0 then raise exception 'Unexpected reception definition.'; end if;
  execute pg_catalog.replace(definition,'auth.uid()','private.request_actor_id()');
  for p in select polname,polrelid,pg_catalog.pg_get_expr(polqual,polrelid) as qualifier,
      pg_catalog.pg_get_expr(polwithcheck,polrelid) as checker
    from pg_catalog.pg_policy where 'work_tracking_receiver'::regrole=any(polroles) loop
    command := pg_catalog.format('alter policy %I on %s',p.polname,p.polrelid::regclass);
    if p.qualifier is not null then command := command || ' using (' || pg_catalog.replace(p.qualifier,'auth.uid()','private.request_actor_id()') || ')'; end if;
    if p.checker is not null then command := command || ' with check (' || pg_catalog.replace(p.checker,'auth.uid()','private.request_actor_id()') || ')'; end if;
    execute command;
  end loop;
end;
$repair$;
revoke work_tracking_receiver from postgres;
do $verification$
begin
  if not pg_catalog.has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE')
    or pg_catalog.has_function_privilege('anon','public.receive_job(jsonb)','EXECUTE')
    or pg_catalog.has_function_privilege('authenticated','private.request_actor_id()','EXECUTE')
    or pg_catalog.has_function_privilege('anon','private.request_actor_id()','EXECUTE')
    or pg_catalog.has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE')
    or pg_catalog.pg_has_role('postgres','work_tracking_receiver','SET')
    or exists (select 1 from pg_catalog.pg_policy where 'work_tracking_receiver'::regrole=any(polroles)
      and (coalesce(pg_catalog.pg_get_expr(polqual,polrelid),'') || coalesce(pg_catalog.pg_get_expr(polwithcheck,polrelid),'')) like '%auth.uid()%') then
    raise exception 'Repair boundary verification failed; transaction rolled back.';
  end if;
end;
$verification$;
commit;
notify pgrst, 'reload schema';
select true as reception_identity_repaired,
  pg_catalog.has_function_privilege('authenticated','public.receive_job(jsonb)','EXECUTE') as authenticated_receive,
  pg_catalog.has_function_privilege('anon','public.receive_job(jsonb)','EXECUTE') as anon_receive,
  pg_catalog.has_table_privilege('authenticated','public.jobs','INSERT,UPDATE,DELETE') as direct_job_write;
