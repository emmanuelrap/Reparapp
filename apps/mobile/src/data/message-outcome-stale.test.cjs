const {test}=require('node:test');const assert=require('node:assert/strict');
const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
test('una recuperación distinta revoca el permiso anterior de apertura',async()=>{
 const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',at='2026-10-06T12:00:00Z';
 const scope={actorId:actor,businessId:biz,jobId:job},request={business_id:biz,job_id:job,operation_key:id,channel:'share',phone:'3111234567',content_text:'Ficticio',artifact:null};
 let raw=null,entry;const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const service={async prepare(s,r){return {...(entry={id,business_id:biz,job_id:job,actor_user_id:actor,created_at:at,channel:r.channel,phone:r.phone,content_text:r.content_text,artifact:null,outcome:'prepared',outcome_at:null}),replayed:false}},async outcome(s,i,outcome){return {...entry,outcome,outcome_at:at}}};
 const store=new MessageDispatchStore(storage),first=new MessageDispatchController(store,service,scope,null),recovered=new MessageDispatchController(store,service,scope,null),stale=new MessageDispatchController(store,service,scope,null);
 await first.prepare(request);await recovered.restore();await stale.restore();assert.equal(first.canOpen,true);assert.equal(recovered.canOpen,false);
 await recovered.resolveWithoutOpening();assert.equal((await store.read(scope)).synced,true);
 assert.equal(first.canOpen,false);let effects=0;await assert.rejects(first.open(async()=>{effects++;return 'unconfirmed'}));assert.equal(effects,0);await assert.rejects(stale.resolveWithoutOpening(),e=>e.code==='OPERATION_PENDING');assert.equal((await store.read(scope)).synced,true);
});
