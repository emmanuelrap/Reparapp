const {test}=require('node:test');const assert=require('node:assert/strict');
const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
test('apertura en curso excluye recuperación sin retrasar el gesto',async()=>{
 const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',at='2026-10-06T12:00:00Z';
 const scope={actorId:actor,businessId:biz,jobId:job},request={business_id:biz,job_id:job,operation_key:id,channel:'share',phone:'3111234567',content_text:'Ficticio',artifact:null};
 let raw=null,entry,finish,effects=0,outcomes=0;const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const service={async prepare(s,r){return {...(entry={id,business_id:biz,job_id:job,actor_user_id:actor,created_at:at,channel:r.channel,phone:r.phone,content_text:r.content_text,artifact:null,outcome:'prepared',outcome_at:null}),replayed:false}},async outcome(s,i,outcome){outcomes++;return {...entry,outcome,outcome_at:at}}};
 const store=new MessageDispatchStore(storage),first=new MessageDispatchController(store,service,scope,null),other=new MessageDispatchController(store,service,scope,null);
 await first.prepare(request);await other.restore();
 const opening=first.open(()=>{effects++;return new Promise(r=>{finish=r})});assert.equal(effects,1);
 await assert.rejects(other.resolveWithoutOpening(),e=>e.code==='OPERATION_PENDING');assert.equal(outcomes,0);
 finish('cancelled');await opening;assert.equal(outcomes,1);assert.equal((await store.read(scope)).outcome,'cancelled');
 await assert.rejects(other.resolveWithoutOpening(),e=>e.code==='OPERATION_PENDING');assert.equal(outcomes,1);assert.equal((await store.read(scope)).outcome,'cancelled');
});
