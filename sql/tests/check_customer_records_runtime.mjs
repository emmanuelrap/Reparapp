// Disposable PostgreSQL fixture only. No managed Supabase mutation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const f=await createCatalogFixture(),{db,a,b,biz,biz2,op,asActor,call}=f;
let count=0;const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
try{
 await db.exec('reset role;set role postgres');
 for(const file of ['18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql'])await db.exec(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 await asActor();
 const job=await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Ruido'});
 const customerId=job.data.customer_id,vehicleId=job.data.vehicle_id;
 const base={business_id:biz,kind:'customer',record_id:customerId,expected_version:1,fields:{name:'Nombre actualizado',phone:null,address:null,internal_note:'Privada'}};
 const request={...base,operation_key:op()};let result;
 await check('update/no-op/replay and unchanged job relationship',async()=>{
  result=await call('edit_customer_record',request);assert.equal(result.data.entry.version,2);assert.equal(result.data.changed,true);
  assert.deepEqual((await call('edit_customer_record',request)).data,result.data);
  assert.equal((await call('edit_customer_record',{...base,operation_key:op(),expected_version:2})).data.changed,false);
  const stored=(await db.query('select customer_id,version from public.jobs where id=$1',[job.data.job_id])).rows[0];assert.equal(stored.customer_id,customerId);assert.equal(stored.version,1);
 });
 await check('operator edits vehicle but cannot change customer or tenant',async()=>{
  await asActor(b);
  const r={business_id:biz,operation_key:op(),kind:'vehicle',record_id:vehicleId,expected_version:1,fields:{description:'Auto identificado',brand:'Nissan',model:null,plate:null,internal_note:null}};
  assert.equal((await call('edit_customer_record',r)).data.entry.customer_id,customerId);
  await assert.rejects(call('edit_customer_record',{...r,operation_key:op(),fields:{...r.fields,customer_id:b}}),/VALIDATION_ERROR/);
  await assert.rejects(call('edit_customer_record',{...r,operation_key:op(),business_id:biz2}),/ACCESS_DENIED/);
  await asActor();
 });
 await check('strict optional fields, stale version and changed operation rejected',async()=>{
  await assert.rejects(call('edit_customer_record',{...request,fields:{...request.fields,name:'Changed'}}),/IDEMPOTENCY_CONFLICT/);
  await assert.rejects(call('edit_customer_record',{...request,operation_key:op()}),/VERSION_CONFLICT/);
  for(const fields of [{name:'',phone:null,address:null,internal_note:null},{name:'Cliente'},{...base.fields,phone:'x'.repeat(41)}])await assert.rejects(call('edit_customer_record',{...base,operation_key:op(),expected_version:2,fields}),/VALIDATION_ERROR/);
 });
 await check('no direct write or auth schema dependency; anonymous execution denied',async()=>{
  await db.exec('reset role');const p=(await db.query("select has_any_column_privilege('authenticated','public.customers','UPDATE') as direct,has_schema_privilege('work_tracking_records','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_records','SET') as delegated")).rows[0];assert.deepEqual(p,{direct:false,managed:false,delegated:false});
  await asActor(null,'anon');await assert.rejects(call('edit_customer_record',request),/permission denied/);await asActor();
 });
 await check('audit failure rolls back entry and receipt',async()=>{
  await db.exec("reset role;create function private.fail_record_audit() returns trigger language plpgsql as $$begin raise exception 'audit_failure';end;$$;create trigger fail_record_audit before insert on private.record_events for each row execute function private.fail_record_audit();");await asActor();
  const r={...base,operation_key:op(),expected_version:2,fields:{...base.fields,name:'Reintento'}};
  await assert.rejects(call('edit_customer_record',r),/audit_failure/);
  await db.exec('reset role;drop trigger fail_record_audit on private.record_events');await asActor();assert.equal((await call('edit_customer_record',r)).replayed,false);
 });
 await check('revoked membership blocks confirmed replay',async()=>{
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${a}'`);await asActor();await assert.rejects(call('edit_customer_record',request),/ACCESS_DENIED/);
 });
 console.log(`${count} customer record checks passed`);
}finally{await db.close();}
