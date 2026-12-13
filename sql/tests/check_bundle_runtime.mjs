import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const bootstrap=`create role anon; create role authenticated; create role service_role;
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
    set role postgres;`;

const modules=['08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql'];
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000101';
const request={business_id:biz,operation_key:op,customer:{mode:'new',name:'Synthetic'},vehicle:{mode:'new',description:'Synthetic car'},intake_reason:'Service'};
async function setup(stage){const db=new PGlite();await db.exec(bootstrap);for(const n of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql'])await db.exec(sql(n));
 for(let i=0;i<stage;i++)await db.exec(sql(modules[i]));
 await db.exec(`insert into auth.users values('${actor}');insert into public.profiles(id,name) values('${actor}','Synthetic owner');insert into public.businesses(id,name,timezone) values('${biz}','Synthetic workshop','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values('${biz}','${actor}','owner');`);return db;}
async function login(db){await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);}
async function receive(db,r){return (await db.query('select public.receive_job($1::jsonb) res',[JSON.stringify(r)])).rows[0].res;}
let passed=0;
try {
for(let stage=0;stage<4;stage++){
 const db=await setup(stage);try{
  await login(db);const old=await receive(db,request);
  const line={business_id:biz,job_id:old.data.job_id,operation_key:'00000000-0000-4000-8000-000000000102',kind:'service',name:'Old service',quantity_milli:1000,unit:'servicio'};
  let added;if(stage>0)added=(await db.query('select public.add_job_item($1::jsonb) res',[JSON.stringify(line)])).rows[0].res;
  await db.exec('reset role;set role postgres');const result=await db.exec(sql('08_10_actualizacion_unificada.sql'));
  assert.deepEqual(result.at(-1).rows[0],{services_and_materials_ready:true,reception_services_ready:true,service_edit_ready:true,anonymous_edit:false,direct_item_update:false});
  await login(db);assert.deepEqual((await receive(db,request)).data,old.data);
  if(added)assert.deepEqual((await db.query('select public.add_job_item($1::jsonb) res',[JSON.stringify(line)])).rows[0].res.data,added.data);
  const received=await receive(db,{...request,operation_key:'00000000-0000-4000-8000-000000000103',requested_services:[{name:'New requested service'}]});
  const edit={business_id:biz,job_id:received.data.job_id,item_id:received.data.requested_service_ids[0],operation_key:'00000000-0000-4000-8000-000000000104',expected_item_version:1,service_status:'performed',name:'Performed service'};
  const edited=(await db.query('select public.edit_job_service($1::jsonb) res',[JSON.stringify(edit)])).rows[0].res;
  const before=(await db.query('select * from public.job_items order by id')).rows;
  await db.exec('reset role;set role postgres');await db.exec(sql('08_10_actualizacion_unificada.sql'));await login(db);
  assert.deepEqual((await db.query('select * from public.job_items order by id')).rows,before);
  assert.deepEqual((await db.query('select public.edit_job_service($1::jsonb) res',[JSON.stringify(edit)])).rows[0].res.data,edited.data);
  console.log('PASS bundle from stage '+[7,8,9,10][stage]+': missing modules, existing receipts, functional receive/edit and repeat preserved');passed++;
 }finally{await db.close();}
}
const db=await setup(0);try{
 const before=(await db.query("select prosrc from pg_proc where oid='public.receive_job(jsonb)'::regprocedure")).rows;
 const bad=sql('08_10_actualizacion_unificada.sql').replace(" if to_regprocedure('private.receive_with_services(jsonb)') is null then", " raise exception 'fixture final module failure'; if to_regprocedure('private.receive_with_services(jsonb)') is null then");
 await assert.rejects(db.exec(bad),/fixture final module failure/);await db.exec('rollback');
 assert.equal((await db.query("select to_regclass('public.job_items') value")).rows[0].value,null);
 assert.deepEqual((await db.query("select prosrc from pg_proc where oid='public.receive_job(jsonb)'::regprocedure")).rows,before);
 assert.equal((await db.query("select exists(select 1 from pg_roles where rolname='work_tracking_items') present")).rows[0].present,false);
 console.log('PASS later module failure rolls back entire bundle including roles and earlier RPC patch');passed++;
 await db.exec('create table public.job_items(id uuid)');await assert.rejects(db.exec(sql('08_10_actualizacion_unificada.sql')),/Partial SQL08/);await db.exec('rollback');console.log('PASS partial installation rejected without replacement');passed++;
}finally{await db.close();}
const tampered=await setup(3);try{
 await tampered.exec('reset role');await tampered.exec("alter function public.edit_job_service(jsonb) set search_path=public");await tampered.exec('set role postgres');
 await assert.rejects(tampered.exec(sql('08_10_actualizacion_unificada.sql')),/Unrecognized installed RPC/);await tampered.exec('rollback');
 console.log('PASS unrecognized installed RPC refused instead of silently skipping');passed++;
}finally{await tampered.close();}
console.log(`${passed} bundle runtime scenarios passed. Cloud/PostgREST not executed.`);

}catch(e){console.error('FAIL '+e.message+' '+(e.where??''));process.exitCode=1;}
