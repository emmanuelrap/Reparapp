-- QA only: inspect prerequisites in the same Supabase project as the app.
-- Run the entire file in a new SQL Editor query as postgres.
-- No users, data, functions, grants, subscriptions or access are created/changed.
-- No credentials, Auth tokens, email addresses or user UUIDs are returned.
-- This is NOT a migration and does NOT verify application behavior.
begin read only;
set local statement_timeout = '15s';

with required_tables(name) as (values
 ('auth.users'), ('public.profiles'), ('public.businesses'),
 ('public.business_members'), ('private.subscription_accounts'),
 ('private.subscription_locations'), ('private.business_subscriptions'),
 ('private.worker_invites'), ('private.location_receipts')
), required_functions(name) as (values
 ('private.enforce_worker_capacity()'),
 ('public.read_subscription_locations(jsonb)'),
 ('public.write_subscription_location(jsonb)'),
 ('public.read_location_lifecycle(jsonb)'),
 ('public.read_worker_team(jsonb)'), ('public.write_worker_team(jsonb)'),
 ('public.accept_worker_invite(jsonb)'), ('public.receive_asset_job(jsonb)')
), required_columns(table_name, column_name) as (values
 ('public.businesses','repair_sector'), ('public.businesses','sector_version'),
 ('public.business_members','team_version'),
 ('private.subscription_locations','closed_at'),
 ('private.subscription_locations','lifecycle_version'),
 ('private.business_subscriptions','max_locations'),
 ('private.business_subscriptions','max_workers_per_location')
), expected_accounts(label, email, existing_role) as (values
 ('existing_owner', 'propietario.prueba@example.com', 'owner'),
 ('existing_operator', 'operador.prueba@example.com', 'operator'),
 ('new_worker_1', 'limites.01.20261015@example.invalid', null),
 ('new_worker_2', 'limites.02.20261015@example.invalid', null),
 ('new_worker_3', 'limites.03.20261015@example.invalid', null),
 ('new_worker_4', 'limites.04.20261015@example.invalid', null),
 ('new_candidate', 'limites.05.20261015@example.invalid', null)
), account_status as (
 select e.label, e.existing_role,
  count(u.id)::integer as auth_matches,
  coalesce(bool_and(u.email_confirmed_at is not null),false) as email_confirmed,
  coalesce(bool_and(u.id is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())),false) as usable,
  count(p.id)::integer as profile_matches,
  coalesce(sum((select count(*) from public.business_members m where m.user_id=u.id)),0)::integer as membership_rows,
  coalesce(sum((select count(*) from public.business_members m where m.user_id=u.id and m.is_active)),0)::integer as active_memberships,
  coalesce(bool_and(exists(select 1 from public.business_members m
   where m.user_id=u.id and m.business_id='417f1d6e-d1da-4a78-9a6e-10420c5ee383'::uuid
    and m.role=e.existing_role and m.is_active)),false) as existing_role_matches
 from expected_accounts e
 left join auth.users u on lower(u.email)=e.email
 left join public.profiles p on p.id=u.id
 group by e.label,e.existing_role
), missing_objects as (
 select name as object_name from required_tables where to_regclass(name) is null
 union all
 select name from required_functions where to_regprocedure(name) is null
 union all
 select r.table_name||'.'||r.column_name from required_columns r
 where not exists(select 1 from pg_catalog.pg_attribute a
  where a.attrelid=to_regclass(r.table_name) and a.attname=r.column_name and a.attnum>0 and not a.attisdropped)
), readiness as (
 select s.*, auth_matches=1 and email_confirmed and usable and
  case when existing_role is null then membership_rows=0 and profile_matches=0
       else existing_role_matches and profile_matches=1 end as ready
 from account_status s
)
select jsonb_build_object(
 'mode','read_only',
 'installer_role_ok',current_user='postgres',
 'schema_ready',not exists(select 1 from missing_objects),
 'missing_objects',coalesce((select jsonb_agg(object_name order by object_name) from missing_objects),'[]'::jsonb),
 'accounts_ready',(select bool_and(ready) from readiness),
 'accounts',(select jsonb_agg(jsonb_build_object(
   'label',label,'auth_matches',auth_matches,'email_confirmed',email_confirmed,
   'usable',usable,'profile_matches',profile_matches,'membership_rows',membership_rows,'active_memberships',active_memberships,
   'existing_role_matches',case when existing_role is null then null else existing_role_matches end,
   'ready',ready) order by label) from readiness),
 'data_changed',false,'access_changed',false,'payments_created',false
) as qa_preflight;
commit;
