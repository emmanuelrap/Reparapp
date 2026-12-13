-- Additive read-only access AFTER 00 + administrative provisioning.
-- Manual SQL Editor execution only. Not an alternative installer; never rerun 00/01/02.
-- No domain writes, users, roles, helpers, seeds or subscription logic.
-- RLS is required before exposing SELECT; no permissive public access.
-- Contracts: docs/access-and-onboarding.md and docs/first-slice-contract.md.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $preflight$
declare
  name text;
  relation oid;
  api_role text;
begin
  if pg_catalog.to_regprocedure('auth.uid()') is null then
    raise exception 'Supabase Auth is missing; no changes applied.';
  end if;
  if not pg_catalog.has_schema_privilege('authenticated', 'public', 'USAGE') then
    raise exception 'Authenticated schema usage is missing; review the project configuration.';
  end if;
  foreach name in array array['public.profiles','public.business_members','public.businesses',
    'public.customers','public.vehicles','public.jobs','public.job_vehicle_details','public.job_events',
    'private.operation_receipts'] loop
    relation := pg_catalog.to_regclass(name);
    if relation is null then raise exception 'Missing table %. Install 00 first.', name; end if;
    if exists (select 1 from pg_catalog.pg_policy where polrelid = relation) then
      raise exception 'Policies already exist on %. Stop: this script does not replace existing security.', name;
    end if;
    foreach api_role in array array['anon','authenticated','service_role'] loop
      if pg_catalog.has_table_privilege(api_role, relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        or pg_catalog.has_any_column_privilege(api_role, relation, 'SELECT,INSERT,UPDATE,REFERENCES') then
        raise exception 'Existing API grants on % for %. Stop and review; no grants were replaced.', name, api_role;
      end if;
    end loop;
  end loop;
  if pg_catalog.has_schema_privilege('authenticated', 'private', 'USAGE,CREATE')
     or pg_catalog.has_schema_privilege('anon', 'private', 'USAGE,CREATE') then
    raise exception 'Unexpected private schema exposure. Stop and review.';
  end if;
end;
$preflight$;

alter table public.profiles enable row level security;
alter table public.business_members enable row level security;
alter table public.businesses enable row level security;
alter table public.customers enable row level security;
alter table public.vehicles enable row level security;
alter table public.jobs enable row level security;
alter table public.job_vehicle_details enable row level security;
alter table public.job_events enable row level security;
alter table private.operation_receipts enable row level security;

create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy business_members_read_own on public.business_members for select to authenticated
  using (user_id = (select auth.uid()) and is_active);
create policy businesses_read_member on public.businesses for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = businesses.id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));
create policy customers_read_member on public.customers for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = customers.business_id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));
create policy vehicles_read_member on public.vehicles for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = vehicles.business_id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));
create policy jobs_read_member on public.jobs for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = jobs.business_id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));
create policy job_vehicle_details_read_member on public.job_vehicle_details for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = job_vehicle_details.business_id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));
create policy job_events_read_member on public.job_events for select to authenticated
  using (exists (select 1 from public.business_members as member
    where member.business_id = job_events.business_id and member.user_id = (select auth.uid()) and member.is_active)
    and exists (select 1 from public.profiles as profile where profile.id = (select auth.uid())));

grant select on table public.profiles, public.business_members, public.businesses, public.customers, public.vehicles, public.jobs, public.job_vehicle_details, public.job_events to authenticated;
-- No private policies/grants; no INSERT/UPDATE/DELETE privileges for clients.
do $verification$
declare
  name text;
  relation oid;
begin
  foreach name in array array['public.profiles','public.business_members','public.businesses',
    'public.customers','public.vehicles','public.jobs','public.job_vehicle_details','public.job_events'] loop
    relation := pg_catalog.to_regclass(name);
    if not (select relrowsecurity from pg_catalog.pg_class where oid = relation)
       or not pg_catalog.has_table_privilege('authenticated', relation, 'SELECT')
       or pg_catalog.has_table_privilege('authenticated', relation, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or pg_catalog.has_any_column_privilege('authenticated', relation, 'INSERT,UPDATE,REFERENCES')
       or pg_catalog.has_table_privilege('anon', relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception 'Read boundary verification failed on %. Transaction rolled back.', name;
    end if;
  end loop;
end;
$verification$;
commit;

-- Expected: eight public rows, RLS true, authenticated SELECT true, writes false.
select c.relname as table_name, c.relrowsecurity as row_security,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_select,
  pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE') as authenticated_write,
  pg_catalog.has_table_privilege('anon', c.oid, 'SELECT') as anon_select
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in
  ('profiles','business_members','businesses','customers','vehicles','jobs','job_vehicle_details','job_events')
order by c.relname;
