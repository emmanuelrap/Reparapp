const test=require('node:test'),assert=require('node:assert/strict'),{EstimateJournal}=require('./job-estimates.ts'),{newRequestedService}=require('../domain/reception-services.ts');
test('late service confirmation cannot remove a newer local service capture',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002',scope={actorId:actor,businessId:actor,jobId:actor};let raw=new Map();const storage={async getItem(k){return raw.get(k)??null},async setItem(k,v){raw.set(k,v)},async removeItem(k){raw.delete(k)}},journal=new EstimateJournal(storage),fields=[{...newRequestedService(op),name:'Borrador posterior'}];
 await journal.saveServices(scope,fields);await assert.rejects(journal.clearServices(scope,op));assert.deepEqual(await journal.readServices(scope),fields);
});

test('matching add-services intent permits confirmed local cleanup',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002',scope={actorId:actor,businessId:actor,jobId:actor};const raw=new Map(),storage={async getItem(k){return raw.get(k)??null},async setItem(k,v){raw.set(k,v)},async removeItem(k){raw.delete(k)}},journal=new EstimateJournal(storage);
 const fields=[{...newRequestedService(op),name:'Servicio'}];await journal.saveServices(scope,fields);await journal.save(scope,{business_id:actor,job_id:actor,operation_key:op,expected_job_version:2,action:'add_services',services:[{service_template_id:null,name:'Servicio',description:null,unit_price_cents:null,warranty_months:null,warranty_coverage:null,warranty_exclusions:null}],lines:null,estimate_id:null,status:null,channel:null,note:null});
 await journal.clearServices(scope,op);assert.deepEqual(await journal.readServices(scope),[]);assert.equal((await journal.read(scope)).operation_key,op);
});
