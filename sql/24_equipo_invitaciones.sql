-- SQL24: owner-managed operator access; manual link, no emails or Auth administration.
-- Install once after SQL23. Never place an Auth admin/secret key in the app.
begin;
set local lock_timeout='5s';set local statement_timeout='60s';
do $preflight$ begin
 if current_user<>'postgres' then raise exception 'Run as postgres';end if;
 if to_regprocedure('public.read_completion_notice(jsonb)') is null then raise exception 'Install SQL23 first';end if;
 if to_regclass('private.worker_invites') is not null or exists(select 1 from pg_roles where rolname='work_tracking_team') then raise exception 'Team already installed; never reinstall';end if;
 if not has_schema_privilege(current_user,'auth','USAGE') or not has_column_privilege(current_user,'auth.users','id','SELECT') or not has_column_privilege(current_user,'auth.users','email','SELECT') or not has_column_privilege(current_user,'auth.users','email_confirmed_at','SELECT') or not has_column_privilege(current_user,'auth.users','is_anonymous','SELECT') then raise exception 'Installer cannot verify own Auth identity; stop, do not broaden Auth permissions';end if;
end;$preflight$;
alter table public.business_members add column team_version integer not null default 1 check(team_version>0);
create table private.worker_invites(
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 email text not null check(email=lower(btrim(email)) and char_length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 token_hash text not null unique,state text not null default 'pending' check(state in ('pending','accepted','revoked')),
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '7 days',version integer not null default 1 check(version>0),
 accepted_by uuid references public.profiles(id),accepted_at timestamptz,revoked_by uuid references public.profiles(id),revoked_at timestamptz,
 check((accepted_by is null)=(accepted_at is null)),check((revoked_by is null)=(revoked_at is null))
);
create index worker_invites_business on private.worker_invites(business_id,created_at desc,id desc);
create table private.team_receipts(
 business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),operation_key uuid not null,
 request_hash text not null,result jsonb not null,created_at timestamptz not null default clock_timestamp(),primary key(business_id,actor_user_id,operation_key)
);
create table private.team_events(
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),actor_user_id uuid not null references auth.users(id),
 action text not null,subject_id uuid not null,occurred_at timestamptz not null default clock_timestamp()
);
create role work_tracking_team nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant work_tracking_team to postgres;grant usage,create on schema public,private to work_tracking_team;
grant execute on function private.request_actor_id(),private.receive_object(jsonb,text[],text),private.receive_uuid(jsonb,text),private.item_integer(jsonb,text,integer,integer,boolean) to work_tracking_team;

-- Narrow privileged readers: never read another account or user-editable metadata.
-- Keep existing Auth grants unchanged. Preflight requires installer access, not delegation.
create function private.team_email() returns text language plpgsql stable security definer set search_path='' as $body$
declare actor uuid:=private.request_actor_id();email text;begin
 if actor is null then raise exception using message='AUTH_REQUIRED';end if;
 select lower(btrim(u.email)) into email from auth.users u where u.id=actor and u.email_confirmed_at is not null and u.is_anonymous is false;
 if not found or email is null or email='' then raise exception using message='EMAIL_UNCONFIRMED';end if;return email;
end;$body$;
create function private.team_is_owner(biz uuid) returns boolean language sql stable security definer set search_path='' as $body$
 select exists(select 1 from public.business_members m where m.business_id=biz and m.user_id=private.request_actor_id() and m.role='owner' and m.is_active);
$body$;
revoke all on function private.team_email(),private.team_is_owner(uuid) from public,anon,authenticated,service_role;
grant execute on function private.team_email(),private.team_is_owner(uuid) to work_tracking_team;
grant select on public.business_members,public.profiles,public.businesses,private.worker_invites,private.team_receipts to work_tracking_team;
grant insert on private.worker_invites,private.team_receipts,private.team_events to work_tracking_team;
grant update(state,version,revoked_by,revoked_at) on private.worker_invites to work_tracking_team;
grant update(is_active,updated_at,team_version) on public.business_members to work_tracking_team;
create policy team_members_read on public.business_members for select to work_tracking_team using(user_id=(select private.request_actor_id()) or private.team_is_owner(business_id));
create policy team_members_update on public.business_members for update to work_tracking_team using(role='operator' and private.team_is_owner(business_id)) with check(role='operator' and private.team_is_owner(business_id));
create policy team_profiles_read on public.profiles for select to work_tracking_team using(id=(select private.request_actor_id()) or exists(select 1 from public.business_members m where m.user_id=profiles.id and private.team_is_owner(m.business_id)));
create policy team_business_read on public.businesses for select to work_tracking_team using(private.team_is_owner(id));
alter table private.worker_invites enable row level security;alter table private.team_receipts enable row level security;alter table private.team_events enable row level security;
revoke all on private.worker_invites,private.team_receipts,private.team_events from public,anon,authenticated,service_role;
create policy team_invites_read on private.worker_invites for select to work_tracking_team using(private.team_is_owner(business_id));
create policy team_invites_insert on private.worker_invites for insert to work_tracking_team with check(created_by=(select private.request_actor_id()) and private.team_is_owner(business_id));
create policy team_invites_update on private.worker_invites for update to work_tracking_team using(private.team_is_owner(business_id)) with check(private.team_is_owner(business_id));
create policy team_receipts_read on private.team_receipts for select to work_tracking_team using(actor_user_id=(select private.request_actor_id()) and private.team_is_owner(business_id));
create policy team_receipts_insert on private.team_receipts for insert to work_tracking_team with check(actor_user_id=(select private.request_actor_id()) and private.team_is_owner(business_id));
create policy team_events_insert on private.team_events for insert to work_tracking_team with check(actor_user_id=(select private.request_actor_id()) and private.team_is_owner(business_id));
create function private.team_invite_entry(i private.worker_invites) returns jsonb language sql immutable set search_path='' as $body$
 select jsonb_build_object('id',i.id,'business_id',i.business_id,'email',i.email,'state',i.state,'version',i.version,'created_at',i.created_at,'expires_at',i.expires_at,'accepted_by',i.accepted_by,'accepted_at',i.accepted_at,'revoked_at',i.revoked_at);
$body$;
create function private.team_member_entry(m public.business_members,p public.profiles) returns jsonb language sql immutable set search_path='' as $body$
 select jsonb_build_object('id',m.id,'business_id',m.business_id,'user_id',m.user_id,'name',p.name,'username',p.username,'role',m.role,'is_active',m.is_active,'version',m.team_version);
$body$;
revoke all on function private.team_invite_entry(private.worker_invites),private.team_member_entry(public.business_members,public.profiles) from public,anon,authenticated,service_role;
grant execute on function private.team_invite_entry(private.worker_invites),private.team_member_entry(public.business_members,public.profiles) to work_tracking_team;

create function public.read_worker_team(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare biz uuid;members jsonb;invites jsonb;begin
 perform private.receive_object(p_request,array['business_id'],'request');biz:=private.receive_uuid(p_request->'business_id','business_id');
 if not private.team_is_owner(biz) then raise exception using message='ACCESS_DENIED';end if;
 select coalesce(jsonb_agg(private.team_member_entry(m,p) order by p.name,m.id),'[]'::jsonb) into members from public.business_members m join public.profiles p on p.id=m.user_id where m.business_id=biz;
 select coalesce(jsonb_agg(private.team_invite_entry(i) order by i.created_at desc,i.id desc),'[]'::jsonb) into invites from private.worker_invites i where i.business_id=biz;
 return jsonb_build_object('business_id',biz,'members',members,'invites',invites);
end;$body$;
create function public.write_worker_team(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare biz uuid;actor uuid;op uuid;action text;hash text;receipt private.team_receipts%rowtype;i private.worker_invites%rowtype;m public.business_members%rowtype;p public.profiles%rowtype;result jsonb;email text;token text;subject uuid;version integer;begin
 action:=p_request->>'action';
 if action='invite' then perform private.receive_object(p_request,array['business_id','operation_key','action','email','token'],'request');
 elsif action='revoke_invite' then perform private.receive_object(p_request,array['business_id','operation_key','action','invite_id','expected_version'],'request');
 elsif action='deactivate' then perform private.receive_object(p_request,array['business_id','operation_key','action','member_id','expected_version'],'request');
 else raise exception using message='VALIDATION_ERROR';end if;
 biz:=private.receive_uuid(p_request->'business_id','business_id');actor:=private.request_actor_id();op:=private.receive_uuid(p_request->'operation_key','operation_key');
 if not private.team_is_owner(biz) then raise exception using message='ACCESS_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended(biz::text,26));
 hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 select * into receipt from private.team_receipts where business_id=biz and actor_user_id=actor and operation_key=op;
 if found then if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 if action='invite' then
  if jsonb_typeof(p_request->'email') is distinct from 'string' or jsonb_typeof(p_request->'token') is distinct from 'string' then raise exception using message='VALIDATION_ERROR';end if;
  email:=p_request->>'email';token:=p_request->>'token';
  if email<>lower(btrim(email)) or char_length(email)>254 or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or token !~ '^[0-9a-f]{64}$' then raise exception using message='VALIDATION_ERROR';end if;
  if exists(select 1 from private.worker_invites where business_id=biz and worker_invites.email=email and state='pending' and expires_at>clock_timestamp()) then raise exception using message='INVITE_EXISTS';end if;
  -- Technical ceiling, not a paid-plan quota. Includes retained history.
  if (select count(*) from private.worker_invites where business_id=biz)>=1000 then raise exception using message='LIMIT_REACHED';end if;
  insert into private.worker_invites(business_id,email,token_hash,created_by) values(biz,email,encode(sha256(convert_to(token,'UTF8')),'hex'),actor) returning * into i;
  subject:=i.id;result:=jsonb_build_object('kind','invite','entry',private.team_invite_entry(i));
 elsif action='revoke_invite' then
  subject:=private.receive_uuid(p_request->'invite_id','invite_id');version:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,false);
  select * into i from private.worker_invites where id=subject and business_id=biz for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;if i.version<>version then raise exception using message='VERSION_CONFLICT';end if;
  if i.state='accepted' then raise exception using message='USE_MEMBER_DEACTIVATION';end if;
  if i.state<>'revoked' then update private.worker_invites set state='revoked',version=version+1,revoked_by=actor,revoked_at=clock_timestamp() where id=subject returning * into i;end if;
  result:=jsonb_build_object('kind','invite','entry',private.team_invite_entry(i));
 else
  subject:=private.receive_uuid(p_request->'member_id','member_id');version:=private.item_integer(p_request->'expected_version','expected_version',1,2147483646,false);
  select * into m from public.business_members where id=subject and business_id=biz for update;
  if not found then raise exception using message='REFERENCE_UNAVAILABLE';end if;if m.role<>'operator' or m.user_id=actor then raise exception using message='ACCESS_DENIED';end if;
  if m.team_version<>version then raise exception using message='VERSION_CONFLICT';end if;
  if m.is_active then update public.business_members set is_active=false,updated_at=clock_timestamp(),team_version=version+1 where id=subject returning * into m;end if;
  update private.worker_invites set state='revoked',version=worker_invites.version+1,revoked_by=actor,revoked_at=clock_timestamp() where business_id=biz and accepted_by=m.user_id and state='accepted';
  select * into p from public.profiles where id=m.user_id;result:=jsonb_build_object('kind','member','entry',private.team_member_entry(m,p));
 end if;
 insert into private.team_events(business_id,actor_user_id,action,subject_id) values(biz,actor,action,subject);
 insert into private.team_receipts(business_id,actor_user_id,operation_key,request_hash,result) values(biz,actor,op,hash,result);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;

-- Restricted privileged acceptance: verifies current Auth email and token before any grant.
-- No new Auth accounts/passwords, no role promotion, no automatic business creation.
create function private.worker_invite_access(p_request jsonb,accept boolean) returns jsonb language plpgsql security definer set search_path='' as $body$
#variable_conflict use_variable
declare actor uuid:=private.request_actor_id();email text;token text;i private.worker_invites%rowtype;m public.business_members%rowtype;p public.profiles%rowtype;op uuid;hash text;receipt private.team_receipts%rowtype;name text;username text;result jsonb;begin
 if accept then perform private.receive_object(p_request,array['token','operation_key','name','username'],'request');else perform private.receive_object(p_request,array['token'],'request');end if;
 email:=private.team_email();
 if jsonb_typeof(p_request->'token') is distinct from 'string' then raise exception using message='INVITE_UNAVAILABLE';end if;token:=p_request->>'token';
 if token !~ '^[0-9a-f]{64}$' then raise exception using message='INVITE_UNAVAILABLE';end if;
 select * into i from private.worker_invites where token_hash=encode(sha256(convert_to(token,'UTF8')),'hex') and worker_invites.email=email;
 if not found then raise exception using message='INVITE_UNAVAILABLE';end if;
 perform pg_advisory_xact_lock(hashtextextended(i.business_id::text,26));
 select * into i from private.worker_invites where id=i.id for update;
 if i.state='revoked' or (i.state='pending' and i.expires_at<=clock_timestamp()) or not exists(select 1 from public.business_members where business_id=i.business_id and user_id=i.created_by and role='owner' and is_active) then raise exception using message='INVITE_UNAVAILABLE';end if;
 if i.state='accepted' and i.accepted_by<>actor then raise exception using message='INVITE_UNAVAILABLE';end if;
 if not accept then return jsonb_build_object('invite',private.team_invite_entry(i),'workshop_name',(select b.name from public.businesses b where b.id=i.business_id));end if;
 op:=private.receive_uuid(p_request->'operation_key','operation_key');hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 select * into receipt from private.team_receipts where business_id=i.business_id and actor_user_id=actor and operation_key=op;
 if found then if receipt.request_hash<>hash then raise exception using message='IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('ok',true,'replayed',true,'data',receipt.result);end if;
 if i.state<>'pending' then raise exception using message='INVITE_ALREADY_ACCEPTED';end if;
 -- Serialize profile creation across invitations from different workshops.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,27));
 name:=p_request->>'name';username:=p_request->>'username';
 if jsonb_typeof(p_request->'name') is distinct from 'string' or name<>btrim(name) or char_length(name) not between 1 and 200 or name !~ '[^[:space:]]' or not (p_request ? 'username') or jsonb_typeof(p_request->'username') not in ('null','string') or username is not null and username !~ '^[a-z0-9][a-z0-9_.-]{2,39}$' then raise exception using message='VALIDATION_ERROR';end if;
 select * into p from public.profiles where id=actor;
 if not found then
  begin insert into public.profiles(id,name,username) values(actor,name,username) returning * into p;
  exception when unique_violation then raise exception using message='USERNAME_TAKEN';end;
 end if;
 select * into m from public.business_members where business_id=i.business_id and user_id=actor for update;
 if found then
  if m.role<>'operator' or m.is_active then raise exception using message='ALREADY_MEMBER';end if;
  update public.business_members set is_active=true,updated_at=clock_timestamp(),team_version=team_version+1 where id=m.id returning * into m;
 else insert into public.business_members(business_id,user_id,role) values(i.business_id,actor,'operator') returning * into m;end if;
 update private.worker_invites set state='accepted',version=version+1,accepted_by=actor,accepted_at=clock_timestamp() where id=i.id returning * into i;
 result:=jsonb_build_object('kind','acceptance','invite',private.team_invite_entry(i),'member',private.team_member_entry(m,p));
 insert into private.team_events(business_id,actor_user_id,action,subject_id) values(i.business_id,actor,'accept',i.id);
 insert into private.team_receipts(business_id,actor_user_id,operation_key,request_hash,result) values(i.business_id,actor,op,hash,result);
 return jsonb_build_object('ok',true,'replayed',false,'data',result);
end;$body$;
revoke all on function private.worker_invite_access(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function private.worker_invite_access(jsonb,boolean) to work_tracking_team;
create function public.inspect_worker_invite(p_request jsonb) returns jsonb language sql security definer set search_path='' as $body$ select private.worker_invite_access(p_request,false);$body$;
create function public.accept_worker_invite(p_request jsonb) returns jsonb language sql security definer set search_path='' as $body$ select private.worker_invite_access(p_request,true);$body$;
alter function public.read_worker_team(jsonb) owner to work_tracking_team;alter function public.write_worker_team(jsonb) owner to work_tracking_team;
alter function public.inspect_worker_invite(jsonb) owner to work_tracking_team;alter function public.accept_worker_invite(jsonb) owner to work_tracking_team;
revoke all on function public.read_worker_team(jsonb),public.write_worker_team(jsonb),public.inspect_worker_invite(jsonb),public.accept_worker_invite(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_worker_team(jsonb),public.write_worker_team(jsonb),public.inspect_worker_invite(jsonb),public.accept_worker_invite(jsonb) to authenticated;
revoke create on schema public,private from work_tracking_team;revoke work_tracking_team from postgres;
do $verify$ begin
 if has_schema_privilege('work_tracking_team','auth','USAGE') or has_any_column_privilege('authenticated','public.business_members','UPDATE') or has_table_privilege('authenticated','private.worker_invites','SELECT') or has_function_privilege('anon','public.accept_worker_invite(jsonb)','EXECUTE') or has_function_privilege('authenticated','private.worker_invite_access(jsonb,boolean)','EXECUTE') or pg_has_role('postgres','work_tracking_team','SET') then raise exception 'Team boundary failed';end if;
end;$verify$;
notify pgrst,'reload schema';commit;
