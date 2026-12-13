// Disposable PostgreSQL only; no managed Supabase mutation or real Auth session.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const {db,a,b,biz,biz2,op,asActor,call}=await createCatalogFixture();let count=0;
const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
try{
 await db.exec('reset role;set role postgres');
 for(const name of ['18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql'])await db.exec(readFileSync(new URL('../'+name,import.meta.url),'utf8'));await asActor();
 const read=()=>call('read_business_settings',{business_id:biz});const initial=await read();
 const fields={...initial.fields,contact_phone:'3111234567',signature:'Taller familiar',template_completed:'Hola, {cliente}. Tu {vehiculo} está terminado. {taller}',include_summary_default:true};
 const request={business_id:biz,operation_key:op(),expected_version:0,fields};let result;
 await check('defaults, no-op, owner write and replay keep one version and no historical business mutation',async()=>{
  assert.equal(initial.version,0);assert.equal(initial.fields.include_summary_default,false);
  assert.equal((await call('write_business_settings',{...request,operation_key:op(),fields:initial.fields})).data.changed,false);
  result=await call('write_business_settings',request);assert.equal(result.data.entry.version,1);assert.deepEqual(result.data.entry.fields,fields);assert.deepEqual((await call('write_business_settings',request)).data,result.data);
  assert.equal((await read()).name,'A');assert.equal((await call('write_business_settings',{...request,operation_key:op(),expected_version:1})).data.changed,false);
 });
 await check('operator reads shared settings but cannot edit or replay owner operation',async()=>{
  await asActor(b);assert.deepEqual((await read()).fields,fields);await assert.rejects(call('write_business_settings',request),/ACCESS_DENIED/);await asActor();
 });
 await check('versions, hashes, strict fields, template tokens and lengths reject invalid changes',async()=>{
  await assert.rejects(call('write_business_settings',{...request,operation_key:op()}),/VERSION_CONFLICT/);
  await assert.rejects(call('write_business_settings',{...request,fields:{...fields,signature:'Changed'}}),/IDEMPOTENCY_CONFLICT/);
  for(const patch of [{unknown:true},{template_received:'Hola {secreto}'},{template_progress:'{cliente}'.repeat(16)},{signature:'x'.repeat(201)},{include_summary_default:'true'},{contact_phone:4}])await assert.rejects(call('write_business_settings',{...request,operation_key:op(),expected_version:1,fields:{...fields,...patch}}),/VALIDATION_ERROR/);
  await assert.rejects(call('write_business_settings',{...request,operation_key:op(),expected_version:1,fields:{signature:'Only'}}),/VALIDATION_ERROR/);
 });
 await check('foreign tenant/anonymous/private/direct-write/Auth-schema boundaries',async()=>{
  await assert.rejects(call('read_business_settings',{business_id:biz2}),/ACCESS_DENIED/);await assert.rejects(call('write_business_settings',{...request,business_id:biz2}),/ACCESS_DENIED/);
  await assert.rejects(db.query('select * from private.business_settings'),/permission denied/);
  await db.exec('reset role');const p=(await db.query("select has_schema_privilege('work_tracking_settings','auth','USAGE') as managed,has_table_privilege('authenticated','private.business_settings','UPDATE') as direct,pg_has_role('postgres','work_tracking_settings','SET') as delegated")).rows[0];assert.deepEqual(p,{managed:false,direct:false,delegated:false});
  await asActor(null,'anon');await assert.rejects(read(),/permission denied/);await asActor();
 });
 await check('audit error rolls back settings and receipt, retry remains first write',async()=>{
  await db.exec("reset role;create function private.fail_settings_audit() returns trigger language plpgsql as $$begin raise exception 'audit_failure';end;$$;create trigger fail_settings_audit before insert on private.settings_events for each row execute function private.fail_settings_audit();");await asActor();
  const r={...request,operation_key:op(),expected_version:1,fields:{...fields,address:'Dirección'}};await assert.rejects(call('write_business_settings',r),/audit_failure/);assert.equal((await read()).version,1);
  await db.exec('reset role;drop trigger fail_settings_audit on private.settings_events');await asActor();assert.equal((await call('write_business_settings',r)).replayed,false);
 });
 await check('revocation blocks read and confirmed replay',async()=>{
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${a}'`);await asActor();await assert.rejects(read(),/ACCESS_DENIED/);await assert.rejects(call('write_business_settings',request),/ACCESS_DENIED/);
 });
 console.log(`${count} settings SQL checks passed; disposable DB only.`);
}finally{await db.close();}
