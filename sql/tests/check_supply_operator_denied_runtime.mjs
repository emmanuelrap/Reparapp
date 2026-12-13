// Disposable PGlite only; no Supabase, real identities or remote writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';

const {db,b,biz,biz2,op,asActor,call}=await createCatalogFixture();
const write=request=>call('write_supply_catalog',request);
const read=()=>call('read_supply_catalog',{business_id:biz});
try{
 await db.exec('reset role;set role postgres');
 await db.exec(readFileSync(new URL('../18_catalogos_tiendas_refacciones.sql',import.meta.url),'utf8'));
 await asActor();
 const fields={name:'Ficha de prueba',description:null,unit_price_cents:null,warranty_months:null,warranty_coverage:null,warranty_exclusions:null,unit:null,purchase_cost_cents:null,store_id:null,phone:null,address:null};
 const created=[];
 for(const kind of ['store','material']){
  const data={...fields,...(kind==='material'?{unit:'pieza'}:{})};
  const request={business_id:biz,operation_key:op(),action:'create',kind,template_id:null,expected_version:null,...data};
  const active=(await write(request)).data.entry;
  const archived=(await write({business_id:biz,operation_key:op(),action:'archive',kind,template_id:active.id,expected_version:active.catalog_version})).data.entry;
  created.push({kind,active,archived,data});
 }
 const before=await read();
 await asActor(b);
 for(const {kind,active,archived,data} of created){
  const identity={business_id:biz,kind,template_id:active.id};
  for(const request of [
   {...identity,operation_key:op(),action:'update',expected_version:archived.catalog_version,...data,name:'Cambio no autorizado'},
   {...identity,operation_key:op(),action:'archive',expected_version:active.catalog_version},
   {...identity,operation_key:op(),action:'restore',expected_version:archived.catalog_version},
  ])await assert.rejects(write(request),/ACCESS_DENIED/);
 }
 const foreign={business_id:biz2,operation_key:op(),action:'create',kind:'store',template_id:null,expected_version:null,...fields};
 await assert.rejects(write(foreign),/ACCESS_DENIED/);
 const after=await read();assert.equal(after.role,'operator');assert.deepEqual(after.items,before.items);
 await asActor(null,'anon');
 await assert.rejects(write({...foreign,business_id:biz}),/permission denied/);
 for(const user of [b,undefined]){
  await asActor(user);
  for(const sql of ["update public.supply_templates set name='Cambio directo'",'delete from public.supply_templates','insert into public.supply_templates default values'])
   await assert.rejects(db.exec(sql),/permission denied/);
 }
 assert.deepEqual((await read()).items,before.items);
 console.log('PASS catalog rejects operator maintenance and cross-business writes, anonymous RPC and direct table writes; fixtures unchanged');
}finally{await db.close();}
