-- ============================================================================
-- Limpieza de datos ficticios de prueba
-- Proyecto Supabase: Automatizacion Servicios (ywqbnwvhcjfryeeidpda)
--
-- QUÉ BORRA
--   * Trabajos, clientes y vehículos ficticios del negocio "Taller Emmanuel".
--   * Todos los datos y negocios de prueba (Taller de prueba, Prueba de cupos,
--     Prueba de vigencia, Prueba de vinculación, Sucursal de prueba).
--
-- QUÉ CONSERVA
--   * La cuenta, el perfil y el negocio "Taller Emmanuel".
--   * Catálogos de servicios e insumos, ajustes del negocio y suscripciones.
--
-- ANTES DE EJECUTAR
--   * Haz respaldo: Dashboard > Project Settings > Database > Backups,
--     o exporta lo que quieras conservar desde el Table Editor.
--   * Pega TODO este archivo en el SQL Editor y pulsa Run.
--     Al final aparece un resumen con lo que quedó.
--
-- Nota: si el editor avisa "Potential issues detected", elige
-- "Run without RLS": solo afecta a tablas temporales de esta sesión.
-- ============================================================================

begin;

-- Negocio que se conserva. Si el nombre cambia, ajusta esta línea.
create temp table _keep on commit drop as
  select id from public.businesses where name = 'Taller Emmanuel';

do $guard$
begin
  if (select count(*) from _keep) <> 1 then
    raise exception 'Se esperaba un único negocio "Taller Emmanuel" y hay %. No se modificó nada.', (select count(*) from _keep);
  end if;
end
$guard$;

create temp table _biz on commit drop as
  select id from public.businesses where id not in (select id from _keep);

create temp table _cust on commit drop as
  select c.id
  from public.customers c
  where c.business_id in (select id from _biz)
     or (c.business_id in (select id from _keep)
         and (c.name ilike '%ficticio%' or c.name like 'QA-%' or c.name ilike 'Cliente %prueba%'));

create temp table _job on commit drop as
  select j.id
  from public.jobs j
  where j.business_id in (select id from _biz)
     or (j.business_id in (select id from _keep)
         and (j.intake_reason ilike '%ficticio%'
              or j.intake_reason like 'QA-%'
              or j.customer_id in (select id from _cust)));

create temp table _veh on commit drop as
  select v.id
  from public.vehicles v
  where v.business_id in (select id from _biz)
     or v.customer_id in (select id from _cust);

create temp table _paths on commit drop as
  select object_path from public.job_media where job_id in (select id from _job);

-- Borrado iterativo: primero los hijos, luego los padres. Nunca desactiva
-- las claves foráneas: si algo no se puede borrar, se conserva y se informa.
do $clean$
declare
  t record;
  b record;
  n bigint;
  pass int := 0;
  progressed boolean := true;
begin
  while progressed and pass < 12 loop
    progressed := false;
    pass := pass + 1;

    for t in
      select ns.nspname as s, c.relname as n, col.column_name as col
      from pg_class c
      join pg_namespace ns on ns.oid = c.relnamespace
      join information_schema.columns col
        on col.table_schema = ns.nspname and col.table_name = c.relname
      where ns.nspname in ('public', 'private')
        and c.relkind = 'r'
        and col.column_name in ('business_id', 'job_id', 'customer_id', 'vehicle_id')
    loop
      begin
        execute format(
          'delete from %I.%I where %I in (select id from %s)',
          t.s, t.n, t.col,
          case t.col
            when 'business_id' then '_biz'
            when 'job_id' then '_job'
            when 'customer_id' then '_cust'
            else '_veh'
          end
        );
        get diagnostics n = row_count;
        if n > 0 then progressed := true; end if;
      exception
        when foreign_key_violation then null;      -- se reintenta en la siguiente pasada
        when insufficient_privilege then null;     -- tablas de suscripciones/locales
      end;
    end loop;
  end loop;

  begin delete from public.job_vehicle_details where job_id in (select id from _job); exception when others then null; end;
  begin delete from public.jobs where id in (select id from _job); exception when foreign_key_violation then null; end;
  begin delete from public.customer_vehicle_options where customer_id in (select id from _cust); exception when others then null; end;
  begin delete from public.vehicles where id in (select id from _veh); exception when foreign_key_violation then null; end;
  begin delete from public.customers where id in (select id from _cust); exception when foreign_key_violation then null; end;

  -- Los negocios de prueba dejan de ser visibles para la cuenta.
  delete from public.business_members where business_id in (select id from _biz);

  -- Se eliminan los negocios de prueba que ya no tengan datos que los referencien.
  -- Los que conserven registros de suscripciones/locales se quedan, invisibles.
  for b in select id from public.businesses where id in (select id from _biz)
  loop
    begin
      delete from public.businesses where id = b.id;
    exception when others then null;
    end;
  end loop;

  begin
    delete from storage.objects where name in (select object_path from _paths);
  exception when others then null;
  end;
end
$clean$;

-- Resumen final.
select
  (select count(*) from public.jobs)      as trabajos,
  (select count(*) from public.customers) as clientes,
  (select count(*) from public.vehicles)  as vehiculos,
  (select count(*) from public.businesses) as negocios,
  (select count(*) from public.business_members) as membresias,
  (select string_agg(name, ', ' order by name) from public.businesses) as negocios_restantes;

commit;
