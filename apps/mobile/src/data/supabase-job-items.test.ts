import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SupabaseJobItems, type JobItemPort } from './supabase-job-items';
import { emptyItem, itemRequest } from '../domain/job-items';
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const scope = { actorId: id, businessId: id, jobId: id }, r = itemRequest({ ...emptyItem('service'), name: 'Cambio' }, id, id, id);
const success = { ok: true, replayed: false, data: { item_id: other, job_id: id, job_version: 2 } };
test('lost reply can retry same key and confirmed response is validated', async () => {
  let count = 0; const seen: unknown[] = [];
  const service = new SupabaseJobItems({ async actor() { return id; }, async add(request) { seen.push(request); if (++count === 1) throw Error('network'); return { data: { ...success, replayed: true }, error: null }; } });
  await assert.rejects(service.add(scope, r), { code: 'REMOTE_ERROR' }); assert.deepEqual(await service.add(scope, r), success.data); assert.deepEqual(seen[0], seen[1]);
});
test('changed actor or job never calls mutation', async () => {
  let calls = 0; const service = new SupabaseJobItems({ async actor() { return other; }, async add() { calls++; return { data: success, error: null }; } });
  await assert.rejects(service.add(scope, r), { code: 'AUTH_REQUIRED' }); await assert.rejects(service.add({ ...scope, jobId: other }, r), { code: 'ACCESS_DENIED' }); assert.equal(calls, 0);
});
test('adding an item does not accept a response after the actor changes',async()=>{
 let actor:string|null=id;const service=new SupabaseJobItems({async actor(){return actor;},async add(){actor=other;return {data:success,error:null};}});
 await assert.rejects(service.add(scope,r),{code:'SESSION_CHANGED'});
});
test('backend setup/domain errors and mismatched success never become confirmed writes', async () => {
  const port = (data: unknown, error: { code?: string; message?: string } | null): JobItemPort => ({ async actor() { return id; }, async add() { return { data, error }; } });
  await assert.rejects(new SupabaseJobItems(port(null, { code: 'PGRST202' })).add(scope, r), { code: 'SETUP_REQUIRED' });
  await assert.rejects(new SupabaseJobItems(port(null, { code: 'P0001', message: 'JOB_CLOSED' })).add(scope, r), { code: 'JOB_CLOSED' });
  await assert.rejects(new SupabaseJobItems(port(null, { code: 'P0001', message: 'VALIDATION_ERROR' })).add(scope, r), { code: 'VALIDATION_ERROR' });
  await assert.rejects(new SupabaseJobItems(port(null, { code: 'OTHER', message: 'VALIDATION_ERROR' })).add(scope, r), { code: 'REMOTE_ERROR' });
  for (const data of [null, { ...success, data: { ...success.data, job_id: other } }, { ...success, data: { ...success.data, job_version: 1 } }]) await assert.rejects(new SupabaseJobItems(port(data, null)).add(scope, r), { code: 'INVALID_DATA' });
});

test('service edit validates complete matching response and does not accept missing version/status',async()=>{
 const request={business_id:id,job_id:id,item_id:other,operation_key:id,expected_item_version:1,name:'Aceite',service_status:'performed'};
 const result={ok:true,replayed:false,data:{item_id:other,job_id:id,job_version:2,item_version:2,changed:true,service_status:'performed'}};
 const service=(data:unknown)=>new SupabaseJobItems({async actor(){return id;},async add(){return {data:success,error:null};},async edit(){return {data,error:null};}});
 assert.equal((await service(result).edit(scope,request)).item_version,2);
 for(const data of [null,{...result,data:{...result.data,item_id:id}},{...result,data:{...result.data,item_version:1}},{...result,data:{...result.data,service_status:'requested'}}])await assert.rejects(service(data).edit(scope,request),{code:'INVALID_DATA'});
 await assert.rejects(new SupabaseJobItems({async actor(){return other;},async add(){return {data:success,error:null};}}).edit(scope,request),{code:'AUTH_REQUIRED'});
});
test('service edit does not accept a response after the actor changes',async()=>{
 let actor:string|null=id;const request={business_id:id,job_id:id,item_id:other,operation_key:id,expected_item_version:1,name:'Aceite',service_status:'performed'};
 const result={ok:true,replayed:false,data:{item_id:other,job_id:id,job_version:2,item_version:2,changed:true,service_status:'performed'}};
 const service=new SupabaseJobItems({async actor(){return actor;},async add(){throw Error();},async edit(){actor=other;return {data:result,error:null};}});
 await assert.rejects(service.edit(scope,request),{code:'SESSION_CHANGED'});
});
test('service edit lost reply retries exact payload and controlled conflict requires review',async()=>{
 const request={business_id:id,job_id:id,item_id:other,operation_key:id,expected_item_version:1,name:'Aceite',service_status:'performed'};const calls:unknown[]=[];
 const service=new SupabaseJobItems({async actor(){return id;},async add(){return {data:success,error:null};},async edit(r){calls.push(r);if(calls.length===1)throw Error('network');return {data:{ok:true,replayed:true,data:{item_id:other,job_id:id,job_version:2,item_version:2,changed:true,service_status:'performed'}},error:null};}});
 await assert.rejects(service.edit(scope,request),{code:'REMOTE_ERROR'});await service.edit(scope,request);assert.deepEqual(calls[0],calls[1]);
 const conflicting=new SupabaseJobItems({async actor(){return id;},async add(){return {data:success,error:null};},async edit(){return {data:null,error:{code:'P0001',message:'VERSION_CONFLICT'}};}});
 await assert.rejects(conflicting.edit(scope,request),{code:'VERSION_CONFLICT'});
});

test('catalog edit confirms matching persisted link, including detach, never an old incomplete response',async()=>{
 const request={business_id:id,job_id:id,item_id:other,operation_key:id,expected_item_version:1,name:'Radiador',service_status:'performed',service_template_id:id};
 const result={ok:true,replayed:false,data:{item_id:other,job_id:id,job_version:2,item_version:2,changed:true,service_status:'performed',service_template_id:id}};
 const service=(data:unknown)=>new SupabaseJobItems({async actor(){return id;},async add(){return {data:success,error:null};},async edit(){return {data,error:null};}});
 await service(result).edit(scope,request);
 for(const link of [undefined,other,null])await assert.rejects(service({...result,data:{...result.data,service_template_id:link}}).edit(scope,request),{code:'INVALID_DATA'});
 await service({...result,data:{...result.data,service_template_id:null}}).edit(scope,{...request,service_template_id:null});
});
