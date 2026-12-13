// Schema-only evidence. No tenant rows, Auth credentials or invitation tokens are read.
// SET search_path=pg_catalog before using this query so identities are fully qualified.
// ACL arrays use byte ordering, never the database's locale-dependent default.
// PostgreSQL 18 also catalogs table NOT NULL constraints; 17 uses attnotnull.
// Both versions verify nullability through the column facts below.
export const catalogQuery=String.raw`
with facts as (
 select 'role:'||r.rolname as key,jsonb_build_object('login',rolcanlogin,'inherit',rolinherit,'super',rolsuper,'create_role',rolcreaterole,'create_db',rolcreatedb,'replication',rolreplication,'bypass',rolbypassrls) as value
 from pg_roles r where rolname like 'work_tracking_%'
 union all
 select 'schema_access:'||r.rolname,jsonb_build_object('public_usage',has_schema_privilege(r.oid,'public','USAGE'),'public_create',has_schema_privilege(r.oid,'public','CREATE'),'private_usage',has_schema_privilege(r.oid,'private','USAGE'),'private_create',has_schema_privilege(r.oid,'private','CREATE'),'auth_usage',has_schema_privilege(r.oid,'auth','USAGE'),'auth_create',has_schema_privilege(r.oid,'auth','CREATE'),'storage_usage',has_schema_privilege(r.oid,'storage','USAGE'),'storage_create',has_schema_privilege(r.oid,'storage','CREATE'))
 from pg_roles r where rolname like 'work_tracking_%'
 union all
 select 'memberships:'||r.rolname,coalesce((select jsonb_agg(jsonb_build_object('role',pg_get_userbyid(m.roleid),'member',pg_get_userbyid(m.member),'admin',m.admin_option) order by pg_get_userbyid(m.roleid),pg_get_userbyid(m.member)) from pg_auth_members m where m.roleid=r.oid or m.member=r.oid),'[]')
 from pg_roles r where rolname like 'work_tracking_%'
 union all
 select 'grants:'||r.rolname,coalesce((select jsonb_agg(g.entry order by g.entry::text collate "C") from (
  select jsonb_build_object('kind','schema','object',n.nspname,'privilege',a.privilege_type,'grantable',a.is_grantable) entry from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where a.grantee=r.oid and n.nspname in ('public','private','auth','storage')
  union all
  select jsonb_build_object('kind','function','object',p.oid::regprocedure::text,'privilege',a.privilege_type,'grantable',a.is_grantable) from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=r.oid and n.nspname in ('public','private','auth','storage')
  union all
  select jsonb_build_object('kind','table','object',n.nspname||'.'||c.relname,'privilege',a.privilege_type,'grantable',a.is_grantable) from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee=r.oid and n.nspname in ('public','private','auth','storage') and c.relkind in ('r','v','p')
  union all
  select jsonb_build_object('kind','column','object',n.nspname||'.'||c.relname||'.'||col.attname,'privilege',a.privilege_type,'grantable',a.is_grantable) from pg_attribute col join pg_class c on c.oid=col.attrelid join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(col.attacl) a where a.grantee=r.oid and n.nspname in ('public','private','auth','storage') and not col.attisdropped
 )g),'[]') from pg_roles r where rolname like 'work_tracking_%'
 union all
 select 'function:'||p.oid::regprocedure::text,jsonb_build_object('owner',pg_get_userbyid(p.proowner),'language',l.lanname,'kind',p.prokind,'definer',p.prosecdef,'config',p.proconfig,'strict',p.proisstrict,'leakproof',p.proleakproof,'volatile',p.provolatile,'parallel',p.proparallel,'returns',p.prorettype::regtype::text,'set',p.proretset,'defaults',p.pronargdefaults,'names',p.proargnames,'modes',p.proargmodes,'source',encode(sha256(convert_to(replace(replace(p.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex'),'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_execute',has_function_privilege('service_role',p.oid,'EXECUTE'))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang where n.nspname in ('public','private') and p.prokind='f'
 union all
 select 'function_grant:'||p.oid::regprocedure::text||':'||case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end||':'||a.privilege_type,jsonb_build_object('grantable',bool_or(a.is_grantable))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner)))a where n.nspname in ('public','private') and p.prokind='f' group by p.oid,a.grantee,a.privilege_type
 union all
 select 'table:'||n.nspname||'.'||c.relname,jsonb_build_object('owner',pg_get_userbyid(c.relowner),'kind',c.relkind,'rls',c.relrowsecurity,'force',c.relforcerowsecurity,'anon_select',has_table_privilege('anon',c.oid,'SELECT'),'anon_write',has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('anon',c.oid,'INSERT,UPDATE,REFERENCES'),'authenticated_select',has_table_privilege('authenticated',c.oid,'SELECT'),'authenticated_write',has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('authenticated',c.oid,'INSERT,UPDATE,REFERENCES'),'service_select',has_table_privilege('service_role',c.oid,'SELECT'),'service_write',has_table_privilege('service_role',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('service_role',c.oid,'INSERT,UPDATE,REFERENCES'))
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind in ('r','p','v')
 union all
 select 'table_grant:'||n.nspname||'.'||c.relname||':'||case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end||':'||a.privilege_type,jsonb_build_object('grantable',bool_or(a.is_grantable))
 from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner)))a where n.nspname in ('public','private') and c.relkind in ('r','p','v') group by n.nspname,c.relname,a.grantee,a.privilege_type
 union all
 select 'column_grant:'||n.nspname||'.'||c.relname||'.'||col.attname||':'||case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end||':'||a.privilege_type,jsonb_build_object('grantable',bool_or(a.is_grantable))
 from pg_attribute col join pg_class c on c.oid=col.attrelid join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(col.attacl)a where n.nspname in ('public','private') and c.relkind in ('r','p','v') and not col.attisdropped group by n.nspname,c.relname,col.attname,a.grantee,a.privilege_type
 union all
 select 'column:'||n.nspname||'.'||c.relname||'.'||a.attname,jsonb_build_object('type',format_type(a.atttypid,a.atttypmod),'null',not a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid),'identity',a.attidentity,'generated',a.attgenerated)
 from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where n.nspname in ('public','private') and c.relkind in ('r','p','v') and a.attnum>0 and not a.attisdropped
 union all
 select 'constraint:'||n.nspname||'.'||c.relname||'.'||x.conname,jsonb_build_object('definition',pg_get_constraintdef(x.oid,false),'valid',x.convalidated,'deferrable',x.condeferrable,'deferred',x.condeferred)
 from pg_constraint x join pg_class c on c.oid=x.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and x.contype<>'n'
 union all
 select 'index:'||n.nspname||'.'||c.relname,jsonb_build_object('table',i.indrelid::regclass::text,'definition',pg_get_indexdef(i.indexrelid,0,false),'valid',i.indisvalid,'ready',i.indisready)
 from pg_index i join pg_class c on c.oid=i.indexrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private')
 union all
 select 'policy:'||n.nspname||'.'||c.relname||'.'||p.polname,jsonb_build_object('table',n.nspname||'.'||c.relname,'roles',(select jsonb_agg(case when r=0 then 'PUBLIC' else pg_get_userbyid(r) end order by case when r=0 then 'PUBLIC' else pg_get_userbyid(r) end) from unnest(p.polroles)r),'command',p.polcmd,'permissive',p.polpermissive,'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid))
 from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private')
 union all
 select 'trigger:'||n.nspname||'.'||c.relname||'.'||t.tgname,jsonb_build_object('enabled',t.tgenabled,'definition',pg_get_triggerdef(t.oid,false))
 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in ('public','private')
)
select coalesce(jsonb_object_agg(key,value),'{}') as catalog from facts
`;
