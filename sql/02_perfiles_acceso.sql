-- Incremental installation after 01_base_acceso_recepcion.sql.
-- Contract: docs/access-and-onboarding.md, section 8. Guide: sql/README.md.
-- Run the WHOLE file as administrator in the identified development project.
-- No credentials, users, memberships, signup triggers or client writes are created.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $preflight$
begin
  if pg_catalog.to_regclass('auth.users') is null
     or pg_catalog.to_regprocedure('auth.uid()') is null
     or pg_catalog.to_regclass('public.business_members') is null then
    raise exception 'Supabase Auth and installation 01 are required. No changes were applied.';
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    raise exception 'Supabase API roles are missing. No changes were applied.';
  end if;
  if not pg_catalog.has_schema_privilege('authenticated', 'public', 'USAGE') then
    raise exception 'Authenticated public schema usage is required. Review existing configuration.';
  end if;
  if pg_catalog.to_regclass('public.profiles') is not null then
    raise exception 'Object public.profiles already exists. Stop and review; nothing was replaced.';
  end if;
end;
$preflight$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  name text not null constraint profiles_name_check check (
    name = pg_catalog.btrim(name) and name ~ '[^[:space:]]'
    and pg_catalog.char_length(name) between 1 and 200
  ),
  username text constraint profiles_username_check check (
    username is null or (
      pg_catalog.char_length(username) between 3 and 40
      and username ~ '^[a-z0-9][a-z0-9_.-]{2,39}$'
    )
  ),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint profiles_username_key unique (username)
);

-- The Auth ID is also the profile ID. Its PK indexes the ownership predicate.
alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated, service_role;
grant select on table public.profiles to authenticated;

create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

-- Catalog assertions are not a substitute for API tests with real Auth sessions.
do $verification$
declare
  profile_oid oid := pg_catalog.to_regclass('public.profiles');
begin
  if not exists (select 1 from pg_catalog.pg_class where oid = profile_oid and relrowsecurity) then
    raise exception 'Profile RLS was not enabled. Installation rolled back.';
  end if;
  if pg_catalog.has_table_privilege('anon', profile_oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or pg_catalog.has_table_privilege('authenticated', profile_oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'Unexpected client profile privileges. Installation rolled back.';
  end if;
  if not pg_catalog.has_table_privilege('authenticated', profile_oid, 'SELECT') then
    raise exception 'Missing authenticated profile SELECT. Installation rolled back.';
  end if;
  if (select pg_catalog.count(*) from pg_catalog.pg_policy where polrelid = profile_oid) <> 1
     or not exists (select 1 from pg_catalog.pg_policy
       where polrelid = profile_oid and polname = 'profiles_select_self'
         and polcmd = 'r' and polpermissive
         and polroles = array[(select oid from pg_catalog.pg_roles where rolname = 'authenticated')]) then
    raise exception 'Unexpected profile read policy. Installation rolled back.';
  end if;
end;
$verification$;

commit;

-- Expected: one row, row_security/authenticated_select true;
-- anon_any_access/authenticated_write false. An empty profile table is expected.
select namespace.nspname as schema_name, relation.relname as table_name,
  relation.relrowsecurity as row_security,
  pg_catalog.has_table_privilege('authenticated', relation.oid, 'SELECT') as authenticated_select,
  pg_catalog.has_table_privilege('anon', relation.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_any_access,
  pg_catalog.has_table_privilege('authenticated', relation.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated_write
from pg_catalog.pg_class as relation
join pg_catalog.pg_namespace as namespace on namespace.oid = relation.relnamespace
where namespace.nspname = 'public' and relation.relname = 'profiles';
