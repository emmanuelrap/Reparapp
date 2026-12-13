-- Initial installation only. Run the WHOLE file in a dedicated Supabase development project.
-- Contract: docs/first-slice-contract.md. Guide: sql/README.md.
-- No users, memberships, business data, public write RPCs or destructive cleanup are included.
-- A name collision aborts this transaction: never remove existing objects to force installation.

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
    'job_vehicle_details', 'job_events'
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

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.customers enable row level security;
alter table public.vehicles enable row level security;
alter table public.jobs enable row level security;
alter table public.job_vehicle_details enable row level security;
alter table public.job_events enable row level security;
alter table private.operation_receipts enable row level security;

-- Only newly created tables are affected. Do not change database-wide default privileges.
revoke all on table public.businesses, public.business_members, public.customers,
  public.vehicles, public.jobs, public.job_vehicle_details, public.job_events,
  private.operation_receipts from public, anon, authenticated, service_role;
grant select on table public.businesses, public.business_members, public.customers,
  public.vehicles, public.jobs, public.job_vehicle_details, public.job_events to authenticated;

-- This base policy does not refer to other protected tables, avoiding policy recursion.
create policy business_members_select_self on public.business_members
  for select to authenticated
  using (user_id = (select auth.uid()) and is_active);

create policy businesses_select_member on public.businesses
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = businesses.id and member.user_id = (select auth.uid()) and member.is_active));
create policy customers_select_member on public.customers
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = customers.business_id and member.user_id = (select auth.uid()) and member.is_active));
create policy vehicles_select_member on public.vehicles
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = vehicles.business_id and member.user_id = (select auth.uid()) and member.is_active));
create policy jobs_select_member on public.jobs
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = jobs.business_id and member.user_id = (select auth.uid()) and member.is_active));
create policy job_vehicle_details_select_member on public.job_vehicle_details
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = job_vehicle_details.business_id and member.user_id = (select auth.uid()) and member.is_active));
create policy job_events_select_member on public.job_events
  for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = job_events.business_id and member.user_id = (select auth.uid()) and member.is_active));

-- Catalog assertions before commit. These are not API tests of Auth/RLS behavior.
do $verification$
declare
  object_name text;
  object_oid oid;
begin
  if pg_catalog.has_schema_privilege('anon', 'private', 'USAGE,CREATE')
     or pg_catalog.has_schema_privilege('authenticated', 'private', 'USAGE,CREATE') then
    raise exception 'Unexpected client access to private schema. Installation rolled back.';
  end if;
  foreach object_name in array array[
    'public.businesses', 'public.business_members', 'public.customers', 'public.vehicles',
    'public.jobs', 'public.job_vehicle_details', 'public.job_events', 'private.operation_receipts'
  ] loop
    object_oid := pg_catalog.to_regclass(object_name);
    if not exists (select 1 from pg_catalog.pg_class where oid = object_oid and relrowsecurity) then
      raise exception 'RLS was not enabled on %. Installation rolled back.', object_name;
    end if;
    if pg_catalog.has_table_privilege('anon', object_oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or pg_catalog.has_table_privilege('authenticated', object_oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception 'Unexpected client privileges on %. Installation rolled back.', object_name;
    end if;
    if object_name = 'private.operation_receipts' then
      if exists (select 1 from pg_catalog.pg_policy where polrelid = object_oid) then
        raise exception 'Unexpected policy on private receipts. Installation rolled back.';
      end if;
      if pg_catalog.has_table_privilege('authenticated', object_oid, 'SELECT') then
        raise exception 'Private receipts are readable by authenticated. Installation rolled back.';
      end if;
    else
      if not pg_catalog.has_table_privilege('authenticated', object_oid, 'SELECT') then
        raise exception 'Missing authenticated SELECT on %. Installation rolled back.', object_name;
      end if;
      if (select pg_catalog.count(*) from pg_catalog.pg_policy where polrelid = object_oid) <> 1
         or not exists (select 1 from pg_catalog.pg_policy
           where polrelid = object_oid and polcmd = 'r' and polpermissive
             and polroles = array[(select oid from pg_catalog.pg_roles where rolname = 'authenticated')]) then
        raise exception 'Unexpected read policy on %. Installation rolled back.', object_name;
      end if;
    end if;
  end loop;
end;
$verification$;

commit;

-- Expected: eight rows; row_security = true for every row.
-- authenticated_select = true on public tables, false on private receipts;
-- anon_any_access and authenticated_write = false everywhere.
select namespace.nspname as schema_name, relation.relname as table_name,
  relation.relrowsecurity as row_security,
  pg_catalog.has_table_privilege('authenticated', relation.oid, 'SELECT') as authenticated_select,
  pg_catalog.has_table_privilege('anon', relation.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_any_access,
  pg_catalog.has_table_privilege('authenticated', relation.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated_write
from pg_catalog.pg_class as relation
join pg_catalog.pg_namespace as namespace on namespace.oid = relation.relnamespace
where (namespace.nspname = 'public' and relation.relname in
  ('businesses', 'business_members', 'customers', 'vehicles', 'jobs', 'job_vehicle_details', 'job_events'))
  or (namespace.nspname = 'private' and relation.relname = 'operation_receipts')
order by namespace.nspname, relation.relname;
