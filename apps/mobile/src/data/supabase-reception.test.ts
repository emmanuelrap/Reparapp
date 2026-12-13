import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SupabaseReceptionService, type ReceptionPort } from './supabase-reception';
import { normalizeRequest } from '../domain/request';
const session = { actor_id: '00000000-0000-4000-8000-000000000011', business_id: '00000000-0000-4000-8000-000000000001' };
const input = { business_id: session.business_id, operation_key: '00000000-0000-4000-8000-000000000101', customer: { mode: 'new', name: ' Cliente ' }, vehicle: { mode: 'new', description: ' Auto ' }, intake_reason: ' Ruido ' };
const result = { ok: true, replayed: false, data: { job_id: '00000000-0000-4000-8000-000000000201', customer_id: '00000000-0000-4000-8000-000000000202', vehicle_id: '00000000-0000-4000-8000-000000000203', job_version: 1, status: 'new' } };
function setup(response: Awaited<ReturnType<ReceptionPort['receive']>> = { data: result, error: null }, actor = session.actor_id) {
  const calls: unknown[] = []; const service = new SupabaseReceptionService({ async actor() { return actor; }, async receive(r) { calls.push(r); return response; } });
  return { service, calls };
}
test('real reception sends normalized domain request, never actor/password/role', async () => {
  const { service, calls } = setup(); assert.deepEqual(await service.receive(session,input),result); assert.deepEqual(calls,[normalizeRequest(input)]);
});
test('wrong session, business and unknown fields cannot invoke the write port',async()=>{
  const { service,calls }=setup(undefined,'00000000-0000-4000-8000-000000000012');
  await assert.rejects(service.receive(session,input),{code:'AUTH_REQUIRED'});
  await assert.rejects(service.receive({...session,actor_id:null},input),{code:'AUTH_REQUIRED'});
  await assert.rejects(service.receive({...session,business_id:result.data.job_id},input),{code:'ACCESS_DENIED'});
  await assert.rejects(service.receive(session,{...input,role:'owner'}),{code:'VALIDATION_ERROR'});assert.equal(calls.length,0);
});
test('only controlled errors/fields are exposed; absent RPC is explicit',async()=>{
  await assert.rejects(setup({data:null,error:{code:'P0001',message:'VALIDATION_ERROR',details:'customer.name'}}).service.receive(session,input),{code:'VALIDATION_ERROR',field:'customer.name'});
  await assert.rejects(setup({data:null,error:{code:'P0001',message:'VALIDATION_ERROR',details:'secret SQL'}}).service.receive(session,input),{code:'VALIDATION_ERROR',field:undefined});
  await assert.rejects(setup({data:null,error:{code:'PGRST202',message:'secret'}}).service.receive(session,input),{code:'OPERATION_UNAVAILABLE'});
  await assert.rejects(setup({data:null,error:{code:'XX000',message:'secret SQL'}}).service.receive(session,input),{code:'REMOTE_ERROR'});
});
test('lost response retries exact key/payload and accepts original receipt',async()=>{
  const calls: unknown[]=[]; const service=new SupabaseReceptionService({async actor(){return session.actor_id;},async receive(r){calls.push(r);if(calls.length===1)throw new Error('Network');return {data:{...result,replayed:true},error:null};}});
  await assert.rejects(service.receive(session,input),{code:'REMOTE_ERROR'});assert.equal((await service.receive(session,input)).replayed,true);assert.deepEqual(calls[0],calls[1]);
});
test('reception does not accept a receipt after the authenticated actor changes',async()=>{
 let actor:string|null=session.actor_id;
 const service=new SupabaseReceptionService({async actor(){return actor;},async receive(){actor=null;return {data:result,error:null};}});
 await assert.rejects(service.receive(session,input),{code:'AUTH_REQUIRED'});
});
test('reception distinguishes switching accounts from signing out',async()=>{
 let actor:string|null=session.actor_id;const service=new SupabaseReceptionService({async actor(){return actor;},async receive(){actor=result.data.job_id;return {data:result,error:null};}});
 await assert.rejects(service.receive(session,input),{code:'SESSION_CHANGED'});
});
test('malformed success and mismatched existing references remain uncertain, not success',async()=>{
  for(const data of [null,{}, {...result,data:{...result.data,job_id:'bad'}}, {...result,data:{...result.data,status:'completed'}}, {...result,replayed:'yes'}]) await assert.rejects(setup({data,error:null}).service.receive(session,input),{code:'REMOTE_ERROR'});
  await assert.rejects(setup().service.receive(session,{...input,customer:{mode:'existing',id:input.operation_key}}),{code:'REMOTE_ERROR'});
});

test('requested reception result must confirm every unique service ID before accepting success',async()=>{
  const r={...input,requested_services:[{name:'Aceite'},{name:'Radiador'}]};
  for(const ids of [undefined,[],[input.operation_key],[input.operation_key,input.operation_key],['bad',input.operation_key]]) {
    await assert.rejects(setup({data:{...result,data:{...result.data,requested_service_ids:ids}},error:null}).service.receive(session,r),{code:'REMOTE_ERROR'});
  }
  const ids=[input.operation_key,result.data.job_id];
  assert.deepEqual((await setup({data:{...result,data:{...result.data,requested_service_ids:ids}},error:null}).service.receive(session,r)).data.requested_service_ids,ids);
});
