-- Compare two isolated instances on the same PostgreSQL major version.
-- Read-only; no source rows, function bodies or credentials in the result.
with policies as (
 select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
 from pg_policies
 where schemaname in ('public','private') or (schemaname='storage' and tablename='objects')
), functions as (
 select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,
        pg_get_userbyid(p.proowner) as owner,p.prosecdef,(select array_agg(x::text order by x::text collate "C") from unnest(coalesce(p.proacl,acldefault('f',p.proowner))) x) as acl,p.proconfig,pg_get_functiondef(p.oid) as definition
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','private') and p.prokind in ('f','p')
), relations as (
 select n.nspname,c.relname,c.relkind,pg_get_userbyid(c.relowner) as owner,c.relrowsecurity,c.relforcerowsecurity,(select array_agg(x::text order by x::text collate "C") from unnest(coalesce(c.relacl,acldefault(case when c.relkind='S' then 's' else 'r' end::"char",c.relowner))) x) as acl
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','private') and c.relkind in ('r','p','v','m','S')
)
select
 (select count(*) from policies) as policy_count,
 (select md5(coalesce(jsonb_agg(to_jsonb(p) order by schemaname collate "C",tablename collate "C",policyname collate "C")::text,'[]')) from policies p) as policy_digest,
 (select count(*) from functions) as function_count,
 (select md5(coalesce(jsonb_agg(to_jsonb(f) order by nspname collate "C",proname collate "C",args collate "C")::text,'[]')) from functions f) as function_digest,
 (select count(*) from relations) as relation_count,
 (select md5(coalesce(jsonb_agg(to_jsonb(r) order by nspname collate "C",relname collate "C")::text,'[]')) from relations r) as relation_digest;
