// Disposable PostgreSQL only; no Supabase/Auth/PostgREST mutation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const f=await createCatalogFixture();const {db,b,c,biz,biz2,op,asActor,call,oldDefinitions}=f;
const fields={name:'Refacción',description:null,unit:'pieza',unit_price_cents:null,purchase_cost_cents:0,store_id:null,phone:null,address:null,warranty_months:6,warranty_coverage:'Defecto',warranty_exclusions:null};
const create=(kind='material',extra={})=>({business_id:biz,operation_key:op(),action:'create',kind,template_id:null,expected_version:null,...fields,...(kind==='store'?{name:'Tienda',unit:null,purchase_cost_cents:null,warranty_months:null,warranty_coverage:null}:{}),...extra});
const write=r=>call('write_supply_catalog',r),read=()=>call('read_supply_catalog',{business_id:biz});
const edit=(e,extra={})=>({...create(e.kind),template_id:e.id,expected_version:e.catalog_version,action:'update',...Object.fromEntries(Object.keys(fields).map(k=>[k,e[k]])),...extra});
const status=(e,action)=>({business_id:biz,operation_key:op(),kind:e.kind,action,template_id:e.id,expected_version:e.catalog_version});
let checks=0;const check=async(name,fn)=>{await fn();console.log('PASS '+name);checks++;};
try{
 await db.exec('reset role;set role postgres');await db.exec(readFileSync(new URL('../18_catalogos_tiendas_refacciones.sql',import.meta.url),'utf8'));await asActor();
 let shop,part,first,result;
 await check('shop/part creation, copies, no-op and exact replay',async()=>{
  shop=(await write(create('store',{phone:'311 123 4567',address:'Centro'}))).data.entry;
  first=create('material',{store_id:shop.id});result=await write(first);part=result.data.entry;
  assert.equal((await read()).items.length,2);assert.deepEqual((await write(first)).data,result.data);assert.equal((await write(edit(part))).data.changed,false);
  part=(await write(edit(part,{name:'Radiador',unit_price_cents:129950}))).data.entry;assert.equal(part.catalog_version,2);
 });
 await check('archived shop cannot be newly linked; unchanged reference preserved; kind protected',async()=>{
  shop=(await write(status(shop,'archive'))).data.entry;
  await assert.rejects(write(create('material',{store_id:shop.id})),/REFERENCE_UNAVAILABLE/);
  part=(await write(edit(part,{description:'Conservar referencia histórica'}))).data.entry;
  await assert.rejects(write(edit(part,{store_id:part.id})),/REFERENCE_UNAVAILABLE/);
  await assert.rejects(write({...status(part,'archive'),kind:'store'}),/REFERENCE_UNAVAILABLE/);
  part=(await write(status(part,'archive'))).data.entry;part=(await write(status(part,'restore'))).data.entry;
  assert.deepEqual((await write(first)).data,result.data);
 });
 await check('operator reads both catalogs, cannot write; cross-business and anonymous blocked',async()=>{
  await asActor(b);assert.equal((await read()).role,'operator');await assert.rejects(write(create('store')),/ACCESS_DENIED/);
  await assert.rejects(call('read_supply_catalog',{business_id:biz2}),/ACCESS_DENIED/);
  await asActor(c);await assert.rejects(read(),/ACCESS_DENIED/);await asActor(null,'anon');await assert.rejects(read(),/permission denied/);await asActor();
 });
 await check('strict fields, old versions, altered intents rejected without extra writes',async()=>{
  for(const r of [edit({...part,catalog_version:1}),create('store',{unit:'pieza'}),create('material',{phone:'123'}),create('material',{name:''}),create('material',{unit_price_cents:1.1}),create('material',{description:undefined}),{...first,name:'Different'},create('material',{created_by:b})])await assert.rejects(write(r));
  assert.equal((await read()).items.length,2);
 });
 await check('old RPC definitions unchanged; no managed Auth or client direct writes',async()=>{
  await db.exec('reset role');const defs=(await db.query("select oid::regprocedure::text as id,prosrc from pg_proc where oid in ('public.add_job_item(jsonb)'::regprocedure,'public.receive_job(jsonb)'::regprocedure,'public.edit_job_service(jsonb)'::regprocedure)")).rows;assert.deepEqual(defs,oldDefinitions);
  const r=(await db.query("select has_table_privilege('authenticated','public.supply_templates','SELECT,INSERT,UPDATE,DELETE') as direct,has_schema_privilege('work_tracking_supply','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_supply','SET') as delegated")).rows[0];assert.deepEqual(r,{direct:false,managed:false,delegated:false});await asActor();
 });
 await check('audit failure rolls back mutation and receipt',async()=>{
  await db.exec("reset role;create function private.fail_supply_audit() returns trigger language plpgsql as $$begin raise exception 'audit_failure';end;$$;create trigger fail_supply_audit before insert on private.supply_catalog_events for each row execute function private.fail_supply_audit();");await asActor();
  const r=create('store');await assert.rejects(write(r),/audit_failure/);assert.equal((await read()).items.length,2);
  await db.exec('reset role;drop trigger fail_supply_audit on private.supply_catalog_events');await asActor();assert.equal((await write(r)).replayed,false);
 });
 await check('job snapshots remain independent when catalog price/name/warranty change',async()=>{
  const received=await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente local'},vehicle:{mode:'new',description:'Auto local'},intake_reason:'Revisión'});
  const line=(await call('add_job_item',{business_id:biz,job_id:received.data.job_id,operation_key:op(),kind:'material',service_template_id:null,save_template:false,name:part.name,description:part.description,quantity_milli:2000,unit:part.unit,unit_price_cents:part.unit_price_cents,purchase_cost_cents:part.purchase_cost_cents,supplied_by:'workshop',material_status:'pending',store_name:shop.name,purchased_on:'2026-10-06',warranty_months:part.warranty_months,warranty_coverage:part.warranty_coverage,warranty_exclusions:part.warranty_exclusions})).data.item_id;
  part=(await write(edit(part,{name:'Otro nombre',unit_price_cents:1,warranty_months:0}))).data.entry;
  const r=(await db.query('select name,unit_price_cents,warranty_months,store_name from public.job_items where id=$1',[line])).rows[0];assert.deepEqual(r,{name:'Radiador',unit_price_cents:129950,warranty_months:6,store_name:'Tienda'});
 });
 await check('each kind bounded at 500 including archived, and read supports both kinds',async()=>{
  await db.exec(`reset role;insert into public.supply_templates(business_id,kind,name,unit,created_by,updated_by,is_archived) select '${biz}','material','Part '||n,'pieza','${f.a}','${f.a}',true from generate_series(1,499) n;`);await asActor();
  assert.equal((await read()).items.filter(i=>i.kind==='material').length,500);await assert.rejects(write(create()),/LIMIT_REACHED/);
  await write(create('store',{name:'Otra tienda'}));assert.equal((await read()).items.length,503);
 });
 await check('revoked membership denies both reads and confirmed replay',async()=>{
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${f.a}';`);await asActor();await assert.rejects(read(),/ACCESS_DENIED/);await assert.rejects(write(first),/ACCESS_DENIED/);
 });
 console.log(`${checks} supply catalog checks passed`);
}finally{await db.close();}
