-- Development only. Create the confirmed email account through Supabase Auth first.
-- Account email and instructions: sql/README.md, "Cuenta de prueba".
-- No passwords, Auth writes, permissions, schema changes or network requests.
-- Run the entire file as administrator in the same development project.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $provision$
declare
  v_user_id uuid;
  v_confirmed boolean;
  v_business_id constant uuid := '417f1d6e-d1da-4a78-9a6e-10420c5ee383';
begin
  if pg_catalog.to_regclass('public.profiles') is null
     or pg_catalog.to_regclass('public.businesses') is null
     or pg_catalog.to_regclass('public.business_members') is null then
    raise exception 'Install the application structure first. No records were created.';
  end if;

  begin
    select id, email_confirmed_at is not null into strict v_user_id, v_confirmed
    from auth.users where pg_catalog.lower(email) = 'propietario.prueba@example.com'
    for key share;
  exception
    when no_data_found then
      raise exception 'Create propietario.prueba@example.com through Supabase Auth first. No records were created.';
    when too_many_rows then
      raise exception 'Multiple matching Auth identities. Stop and review; no records were created.';
  end;
  if not v_confirmed then
    raise exception 'Confirm the test account through Supabase Auth before provisioning.';
  end if;

  insert into public.profiles (id, name, username)
  values (v_user_id, 'Propietario de prueba', 'propietario_prueba')
  on conflict (id) do nothing;
  if not exists (select 1 from public.profiles
    where id = v_user_id and name = 'Propietario de prueba' and username = 'propietario_prueba') then
    raise exception 'Existing profile differs from the fixture. Nothing was overwritten.';
  end if;

  insert into public.businesses (id, name, timezone)
  values (v_business_id, 'Taller de prueba', 'America/Mazatlan')
  on conflict (id) do nothing;
  if not exists (select 1 from public.businesses
    where id = v_business_id and name = 'Taller de prueba'
      and timezone = 'America/Mazatlan' and industry = 'workshop' and currency = 'MXN') then
    raise exception 'Existing business differs from the fixture. Nothing was overwritten.';
  end if;

  insert into public.business_members (business_id, user_id, role, is_active)
  values (v_business_id, v_user_id, 'owner', true)
  on conflict (business_id, user_id) do nothing;
  if not exists (select 1 from public.business_members
    where business_id = v_business_id and user_id = v_user_id and role = 'owner' and is_active) then
    raise exception 'Existing membership differs from the fixture. No role was changed.';
  end if;
end;
$provision$;

commit;

-- Expected: one row; user/profile/business/membership provisioned.
-- This result does NOT verify sign-in or access from the app.
select profile.id as user_id, profile.name, profile.username,
  business.id as business_id, business.name as business_name,
  member.role, member.is_active
from public.profiles as profile
join public.business_members as member on member.user_id = profile.id
join public.businesses as business on business.id = member.business_id
where business.id = '417f1d6e-d1da-4a78-9a6e-10420c5ee383'
  and profile.username = 'propietario_prueba';
