-- Single-file initial development installation: reception + personal profiles.
-- Alternative to 01 + 02, NOT an additional migration. Stop if either was applied.
-- No RLS statements or row policies; NO access for API roles until a security migration.
-- Manual SQL Editor administration only. Do not connect the app or use production data.
-- Contracts: docs/first-slice-contract.md and docs/access-and-onboarding.md.
-- No users, seed data, public write RPCs, default privilege changes or cleanup.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $preflight$
declare
  object_name text;
begin
  if pg_catalog.to_regclass('auth.users') is null
     or pg_catalog.to_regprocedure('auth.uid()') is null then
    raise exception 'Supabase Auth prerequisites are missing. No changes were applied.';
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    raise exception 'Supabase API roles are missing. No changes were applied.';
  end if;
  if exists (select 1 from pg_catalog.pg_namespace where nspname = 'private') then
    raise exception 'Schema private already exists. Stop and review its contents; do not delete it.';
  end if;
  foreach object_name in array array[
    'businesses', 'business_members', 'customers', 'vehicles', 'jobs',
    'job_vehicle_details', 'job_events', 'profiles'
  ] loop
    if pg_catalog.to_regclass('public.' || object_name) is not null then
      raise exception 'Object public.% already exists. Stop and review; nothing was replaced.', object_name;
    end if;
  end loop;
end;
$preflight$;

-- New internal schema only; existing schemas and their permissions are not modified.
create schema private;
revoke all on schema private from public, anon, authenticated, service_role;

create function private.is_known_timezone(p_name text)
returns boolean
language sql stable security invoker
set search_path = ''
as $timezone$
  select exists (
    select 1 from pg_catalog.pg_timezone_names as zone where zone.name = p_name
  );
$timezone$;
revoke all on function private.is_known_timezone(text) from public, anon, authenticated, service_role;

create table public.businesses (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  name text not null check (name = pg_catalog.btrim(name) and name ~ '[^[:space:]]' and pg_catalog.char_length(name) between 1 and 200),
  industry text not null default 'workshop' check (industry = 'workshop'),
  currency text not null default 'MXN' check (currency = 'MXN'),
  timezone text not null check (private.is_known_timezone(timezone)),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table public.business_members (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('owner', 'operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (business_id, user_id)
);

create table public.customers (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null check (name = pg_catalog.btrim(name) and name ~ '[^[:space:]]' and pg_catalog.char_length(name) between 1 and 200),
  phone text check (phone is null or (phone = pg_catalog.btrim(phone) and phone ~ '[^[:space:]]' and pg_catalog.char_length(phone) <= 40)),
  address text check (address is null or (address = pg_catalog.btrim(address) and address ~ '[^[:space:]]' and pg_catalog.char_length(address) <= 500)),
  internal_note text check (internal_note is null or (internal_note = pg_catalog.btrim(internal_note) and internal_note ~ '[^[:space:]]' and pg_catalog.char_length(internal_note) <= 4000)),
  archived_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  version integer not null default 1 check (version > 0),
  unique (business_id, id)
);

create table public.vehicles (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  description text not null check (description = pg_catalog.btrim(description) and description ~ '[^[:space:]]' and pg_catalog.char_length(description) between 1 and 200),
  brand text check (brand is null or (brand = pg_catalog.btrim(brand) and brand ~ '[^[:space:]]' and pg_catalog.char_length(brand) <= 100)),
  model text check (model is null or (model = pg_catalog.btrim(model) and model ~ '[^[:space:]]' and pg_catalog.char_length(model) <= 100)),
  plate text check (plate is null or (plate = pg_catalog.btrim(plate) and plate ~ '[^[:space:]]' and pg_catalog.char_length(plate) <= 30)),
  internal_note text check (internal_note is null or (internal_note = pg_catalog.btrim(internal_note) and internal_note ~ '[^[:space:]]' and pg_catalog.char_length(internal_note) <= 4000)),
  archived_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  version integer not null default 1 check (version > 0),
  unique (business_id, id)
);

create table public.jobs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  customer_id uuid not null,
  intake_reason text not null check (intake_reason = pg_catalog.btrim(intake_reason) and intake_reason ~ '[^[:space:]]' and pg_catalog.char_length(intake_reason) between 1 and 2000),
  diagnosis text check (diagnosis is null or (diagnosis = pg_catalog.btrim(diagnosis) and diagnosis ~ '[^[:space:]]' and pg_catalog.char_length(diagnosis) <= 4000)),
  internal_note text check (internal_note is null or (internal_note = pg_catalog.btrim(internal_note) and internal_note ~ '[^[:space:]]' and pg_catalog.char_length(internal_note) <= 4000)),
  status text not null default 'new' check (status in ('new', 'in_progress', 'blocked', 'completed', 'delivered', 'cancelled')),
  estimated_duration_minutes integer check (estimated_duration_minutes > 0),
  planned_delivery_date date,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  version integer not null default 1 check (version > 0),
  unique (business_id, id),
  foreign key (business_id, customer_id) references public.customers(business_id, id) on delete restrict
);

create table public.job_vehicle_details (
  business_id uuid not null references public.businesses(id) on delete restrict,
  job_id uuid primary key,
  vehicle_id uuid not null,
  foreign key (business_id, job_id) references public.jobs(business_id, id) on delete restrict,
  foreign key (business_id, vehicle_id) references public.vehicles(business_id, id) on delete restrict
);

create table public.job_events (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  job_id uuid not null,
  event_type text not null check (event_type in ('job_received', 'job_details_updated')),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  occurred_at timestamptz not null default pg_catalog.now(),
  job_version integer not null check (job_version > 0),
  reason text check (reason is null or (reason = pg_catalog.btrim(reason) and reason ~ '[^[:space:]]' and pg_catalog.char_length(reason) <= 1000)),
  data jsonb not null check (pg_catalog.jsonb_typeof(data) = 'object'),
  unique (business_id, id),
  unique (business_id, job_id, job_version),
  foreign key (business_id, job_id) references public.jobs(business_id, id) on delete restrict
);

create table private.operation_receipts (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  operation_type text not null check (operation_type in ('receive_job', 'update_job_details')),
  operation_key uuid not null,
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null check (pg_catalog.jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default pg_catalog.now(),
  unique (business_id, actor_user_id, operation_type, operation_key)
);

-- Tenant reads, stable lists and FK lookups. No trigram/FTS extension is required.
create index business_members_user_business_idx on public.business_members (user_id, business_id);
create index customers_business_archive_idx on public.customers (business_id, archived_at, id);
create index customers_created_by_idx on public.customers (created_by);
create index customers_updated_by_idx on public.customers (updated_by);
create index vehicles_business_archive_idx on public.vehicles (business_id, archived_at, id);
create index vehicles_created_by_idx on public.vehicles (created_by);
create index vehicles_updated_by_idx on public.vehicles (updated_by);
create index jobs_business_created_idx on public.jobs (business_id, created_at desc, id desc);
create index jobs_business_status_created_idx on public.jobs (business_id, status, created_at desc, id desc);
create index jobs_business_customer_idx on public.jobs (business_id, customer_id);
create index jobs_created_by_idx on public.jobs (created_by);
create index jobs_updated_by_idx on public.jobs (updated_by);
create index job_vehicle_details_business_vehicle_idx on public.job_vehicle_details (business_id, vehicle_id, job_id);
create index job_events_business_job_occurred_idx on public.job_events (business_id, job_id, occurred_at, id);
create index job_events_actor_idx on public.job_events (actor_user_id);
create index operation_receipts_actor_idx on private.operation_receipts (actor_user_id);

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

-- Remove automatic API grants only on newly created tables.
revoke all on table public.businesses, public.business_members, public.customers,
  public.vehicles, public.jobs, public.job_vehicle_details, public.job_events,
  public.profiles, private.operation_receipts
  from public, anon, authenticated, service_role;

-- Confirm the closed API boundary before commit; these are not runtime API tests.
do $verification$
declare
  object_name text;
  object_oid oid;
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated', 'service_role'] loop
    if pg_catalog.has_schema_privilege(role_name, 'private', 'USAGE,CREATE') then
      raise exception 'Unexpected API access to private schema. Installation rolled back.';
    end if;
    if pg_catalog.has_function_privilege(role_name, 'private.is_known_timezone(text)', 'EXECUTE') then
      raise exception 'Unexpected API access to internal helper. Installation rolled back.';
    end if;
    foreach object_name in array array[
      'public.businesses', 'public.business_members', 'public.customers', 'public.vehicles',
      'public.jobs', 'public.job_vehicle_details', 'public.job_events', 'public.profiles',
      'private.operation_receipts'
    ] loop
      object_oid := pg_catalog.to_regclass(object_name);
      if object_oid is null then
        raise exception 'Missing table %. Installation rolled back.', object_name;
      end if;
      if pg_catalog.has_table_privilege(role_name, object_oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         or pg_catalog.has_any_column_privilege(role_name, object_oid, 'SELECT,INSERT,UPDATE,REFERENCES') then
        raise exception 'Unexpected API privileges for % on %. Installation rolled back.', role_name, object_name;
      end if;
      if exists (select 1 from pg_catalog.pg_policy where polrelid = object_oid) then
        raise exception 'Unexpected policy on %. Review project automation; nothing was disabled.', object_name;
      end if;
    end loop;
  end loop;
end;
$verification$;

commit;

-- Expected: nine rows, all three *_any_access flags false.
-- row_security reports the project state; this file does not enable or disable RLS.
select namespace.nspname as schema_name, relation.relname as table_name,
  relation.relrowsecurity as row_security,
  pg_catalog.has_table_privilege('anon', relation.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_any_access,
  pg_catalog.has_table_privilege('authenticated', relation.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated_any_access,
  pg_catalog.has_table_privilege('service_role', relation.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as service_role_any_access
from pg_catalog.pg_class as relation
join pg_catalog.pg_namespace as namespace on namespace.oid = relation.relnamespace
where (namespace.nspname = 'public' and relation.relname in
  ('businesses', 'business_members', 'customers', 'vehicles', 'jobs', 'job_vehicle_details', 'job_events', 'profiles'))
  or (namespace.nspname = 'private' and relation.relname = 'operation_receipts')
order by namespace.nspname, relation.relname;
