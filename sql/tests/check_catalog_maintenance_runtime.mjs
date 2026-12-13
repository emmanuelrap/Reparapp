// Disposable PostgreSQL; synthetic subjects, not Supabase Auth/PostgREST.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
export async function createCatalogFixture(){
 const db=new PGlite();let seq=3000;
 const a='00000000-0000-4000-8000-000000000011',b='00000000-0000-4000-8000-000000000012',c='00000000-0000-4000-8000-000000000013',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
 const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
 const asActor=async(id=a,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
 const call=async(name,r)=>(await db.query('select public.'+name+'($1::jsonb) as r',[JSON.stringify(r)])).rows[0].r;
 await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema public,auth to authenticated,anon,service_role; grant execute on function auth.uid() to public;
    -- Keep the PGlite bootstrap superuser separate from the simulated SQL Editor role.
    create role fixture_admin superuser; set session authorization fixture_admin;
    alter role postgres rename to fixture_bootstrap;
    create role postgres nologin nosuperuser createrole createdb nobypassrls;
    grant usage,create on schema public to postgres with grant option;
    -- Managed auth: installer can use but cannot delegate schema privileges.
    alter schema auth owner to fixture_bootstrap;
    grant usage on schema auth to postgres;
    alter table auth.users owner to postgres; alter function auth.uid() owner to postgres;
    do $$begin execute format('grant create on database %I to postgres',current_database());end;$$;
    set role postgres;`);
 for(const f of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql','12_inicio_taller.sql','13_pagos_anticipos.sql','15_cambiar_servicio_catalogo.sql'])await db.exec(sql(f));
 await db.exec(`reset role;insert into auth.users values ('${a}'),('${b}'),('${c}');insert into public.profiles(id,name) values ('${a}','Owner'),('${b}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${a}','owner'),('${biz}','${b}','operator'),('${biz2}','${c}','owner');`);

 const oldDefinitions=(await db.query("select oid::regprocedure::text as id,prosrc from pg_proc where oid in ('public.add_job_item(jsonb)'::regprocedure,'public.receive_job(jsonb)'::regprocedure,'public.edit_job_service(jsonb)'::regprocedure)")).rows;
 await db.exec('set role postgres');await db.exec(sql('16_editar_insumos.sql'));await db.exec(sql('17_catalogo_servicios.sql'));await asActor();
 return {db,a,b,c,biz,biz2,op,asActor,call,oldDefinitions};
}
async function run(){
 const f=await createCatalogFixture();const {db,a,b,c,biz,biz2,op,asActor,call,oldDefinitions}=f;let passed=0;
 const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
 const write=r=>call('write_service_catalog',r);const read=()=>call('read_service_catalog',{business_id:biz});
 const fields={name:'Cambio de radiador',description:'Servicio completo',unit_price_cents:85000,warranty_months:6,warranty_coverage:'Mano de obra',warranty_exclusions:'Mal uso'};
 const create=(extra={})=>({business_id:biz,operation_key:op(),action:'create',template_id:null,expected_version:null,...fields,...extra});
 const edit=(entry,extra={})=>({business_id:biz,operation_key:op(),action:'update',template_id:entry.id,expected_version:entry.catalog_version,...Object.fromEntries(Object.keys(fields).map(k=>[k,entry[k]])),...extra});
 const status=(entry,action)=>({business_id:biz,operation_key:op(),action,template_id:entry.id,expected_version:entry.catalog_version});
 let entry,created,first,job,item,archive,archiveResult;
 try{
 await check('17 preserves earlier RPCs and grants only catalog boundary, no managed Auth/schema delegation',async()=>{
  await db.exec('reset role');const defs=(await db.query("select oid::regprocedure::text as id,prosrc from pg_proc where oid in ('public.add_job_item(jsonb)'::regprocedure,'public.receive_job(jsonb)'::regprocedure,'public.edit_job_service(jsonb)'::regprocedure)")).rows;assert.deepEqual(defs,oldDefinitions);
  const r=(await db.query("select has_function_privilege('authenticated','public.write_service_catalog(jsonb)','EXECUTE') as auth,has_function_privilege('anon','public.write_service_catalog(jsonb)','EXECUTE') as anon,has_any_column_privilege('authenticated','public.service_templates','UPDATE') as direct,has_schema_privilege('work_tracking_catalog','auth','USAGE') as managed,has_schema_privilege('work_tracking_catalog','private','CREATE') as ddl,pg_has_role('postgres','work_tracking_catalog','SET') as delegate")).rows[0];assert.deepEqual(r,{auth:true,anon:false,direct:false,managed:false,ddl:false,delegate:false});await asActor();
 });
 await check('create, replay, no-op and editing retain one ID and snapshot guarantee',async()=>{
  first=create();created=await write(first);entry=created.data.entry;assert.equal((await read()).items.length,1);assert.equal(entry.catalog_version,1);
  assert.deepEqual((await write(first)).data,created.data);assert.equal((await write(edit(entry))).data.changed,false);
  const received=await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente local'},vehicle:{mode:'new',description:'Auto local'},intake_reason:'Ruido'});job=received.data.job_id;
  item=(await call('add_job_item',{business_id:biz,job_id:job,operation_key:op(),kind:'service',service_template_id:entry.id,save_template:false,quantity_milli:1000,unit:'servicio',...fields,note:'Conservar nota'})).data.item_id;
  entry=(await write(edit(entry,{name:'Radiador actualizado',unit_price_cents:95000,warranty_months:3}))).data.entry;assert.equal(entry.catalog_version,2);assert.equal(entry.id,created.data.entry.id);
  const old=(await db.query('select name,unit_price_cents,warranty_months,note from public.job_items where id=$1',[item])).rows[0];assert.deepEqual(old,{name:fields.name,unit_price_cents:85000,warranty_months:6,note:'Conservar nota'});
 });
 await check('archive hides operational reads, blocks stale selections, keeps line/reference and confirmed replay',async()=>{
  archive=status(entry,'archive');archiveResult=await write(archive);entry=archiveResult.data.entry;
  assert.equal((await db.query('select * from public.service_templates')).rows.length,0);assert.equal((await read()).items[0].is_archived,true);
  await assert.rejects(call('add_job_item',{business_id:biz,job_id:job,operation_key:op(),kind:'service',service_template_id:entry.id,save_template:false,quantity_milli:1000,unit:'servicio',...fields}),/REFERENCE_UNAVAILABLE/);
  await assert.rejects(call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Nuevo'},vehicle:{mode:'new',description:'Nuevo'},intake_reason:'Cambio',requested_services:[{service_template_id:entry.id,...fields}]}),/REFERENCE_UNAVAILABLE/);
  await call('edit_job_service',{business_id:biz,job_id:job,item_id:item,operation_key:op(),expected_item_version:1,service_template_id:entry.id,name:fields.name,description:fields.description,note:'Conservar nota',unit_price_cents:85000,warranty_months:6,warranty_coverage:fields.warranty_coverage,warranty_exclusions:fields.warranty_exclusions,service_status:'performed'});
  assert.deepEqual((await write(first)).data,created.data);assert.deepEqual((await write(archive)).data,archiveResult.data);
 });
 await check('restore works; operators read but cannot administer and can choose active catalog in a work',async()=>{
  entry=(await write(status(entry,'restore'))).data.entry;assert.equal(entry.is_archived,false);await asActor(b);assert.equal((await read()).role,'operator');
  for(const r of [create(),edit(entry),status(entry,'archive')])await assert.rejects(write(r),/ACCESS_DENIED/);
  await call('add_job_item',{business_id:biz,job_id:job,operation_key:op(),kind:'service',service_template_id:entry.id,save_template:false,quantity_milli:1000,unit:'servicio',...fields});await asActor();
 });
 await check('optimistic conflicts, unknown fields, invalid limits and changed key never write',async()=>{
  for(const r of [edit({...entry,catalog_version:1}),create({name:''}),create({unit_price_cents:-1}),create({warranty_months:121}),create({created_by:b}),{...archive,action:'restore'},create({description:undefined})])await assert.rejects(write(r));
  assert.equal((await read()).items.length,1);assert.equal((await read()).items[0].catalog_version,entry.catalog_version);
 });
 await check('tenant, missing profile, revoked owner, anonymous and direct-write boundaries',async()=>{
  await assert.rejects(call('read_service_catalog',{business_id:biz2}),/ACCESS_DENIED/);await assert.rejects(write(create({business_id:biz2})),/ACCESS_DENIED/);
  await asActor(c);await assert.rejects(call('read_service_catalog',{business_id:biz2}),/ACCESS_DENIED/);await asActor(null);await assert.rejects(read(),/AUTH_REQUIRED/);await asActor(a,'anon');await assert.rejects(read());
  await db.exec(`reset role;update public.business_members set is_active=false where user_id='${a}'`);await asActor();await assert.rejects(write(first),/ACCESS_DENIED/);
  await db.exec(`reset role;update public.business_members set is_active=true where user_id='${a}'`);await asActor();
  for(const q of ["update public.service_templates set name='X'",'delete from public.service_templates','select * from private.service_catalog_receipts','select * from private.service_catalog_events'])await assert.rejects(db.exec(q));
 });
 await check('audit failure rolls back template/version/receipt; identical retry succeeds',async()=>{
  await db.exec("reset role;create function public.fail_catalog_audit() returns trigger language plpgsql as $$begin raise exception 'fixture audit failure';end;$$;create trigger fail_catalog_audit before insert on private.service_catalog_events for each row execute function public.fail_catalog_audit()");await asActor();
  const request=edit(entry,{unit_price_cents:null});await assert.rejects(write(request),/fixture audit failure/);assert.equal((await read()).items[0].catalog_version,entry.catalog_version);
  await db.exec('reset role;drop trigger fail_catalog_audit on private.service_catalog_events;drop function public.fail_catalog_audit()');await asActor();entry=(await write(request)).data.entry;assert.equal(entry.unit_price_cents,null);
 });
 await check('archive no-op and catalog cap count archived; earlier save_template path stays compatible; reinstall refuses',async()=>{
  const r=await write(status(entry,'archive'));entry=r.data.entry;assert.equal((await write(status(entry,'archive'))).data.changed,false);
  await call('add_job_item',{business_id:biz,job_id:job,operation_key:op(),kind:'service',service_template_id:null,save_template:true,quantity_milli:1000,unit:'servicio',...fields});
  await db.exec(`reset role;insert into public.service_templates(business_id,name,created_by,is_archived) select '${biz}','Archived '||n,'${a}',true from generate_series(1,498) n`);await asActor();assert.equal((await read()).items.length,500);await assert.rejects(write(create()),/LIMIT_REACHED/);
  await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('17_catalogo_servicios.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.equal((await read()).items.length,500);
 });
 console.log(`${passed} catalog SQL checks passed`);
 }finally{await db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error(e.message);process.exitCode=1;});
