// Isolated PGlite only; no Supabase, real identities or remote writes.
import assert from 'node:assert/strict';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';

const {db,a,b,biz,op,asActor,call}=await createCatalogFixture();
const write=request=>call('write_service_catalog',request);
const read=()=>call('read_service_catalog',{business_id:biz});
try{
 const fields={name:'Servicio de prueba',description:null,unit_price_cents:null,warranty_months:null,warranty_coverage:null,warranty_exclusions:null};
 const created=(await write({business_id:biz,operation_key:op(),action:'create',template_id:null,expected_version:null,...fields})).data.entry;
 const archived=(await write({business_id:biz,operation_key:op(),action:'archive',template_id:created.id,expected_version:created.catalog_version})).data.entry;
 const before=(await read()).items;
 await asActor(b);
 assert.equal((await read()).role,'operator');
 await assert.rejects(write({business_id:biz,operation_key:op(),action:'restore',template_id:archived.id,expected_version:archived.catalog_version}),/ACCESS_DENIED/);
 for(const sql of ["update public.service_templates set name='Cambio directo'",'delete from public.service_templates'])await assert.rejects(db.exec(sql),/permission denied/);
 assert.deepEqual((await read()).items,before);
 await asActor(a);
 assert.deepEqual((await read()).items,before);
 console.log('PASS operator restore and direct update/delete denied; archived service unchanged');
}finally{await db.close();}
