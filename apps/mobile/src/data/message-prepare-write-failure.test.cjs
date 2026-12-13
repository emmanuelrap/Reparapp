const test=require('node:test'),assert=require('node:assert/strict'),{MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
test('uncertain message journal write is recovered before another operation is prepared',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',scope={actorId:actor,businessId:actor,jobId:actor},request={business_id:actor,job_id:actor,operation_key:a,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 let raw=null,first=true,sends=0,sent=null;const storage={async getItem(){return raw},async setItem(k,v){raw=v;if(first){first=false;throw Error('lost acknowledgement')}},async removeItem(){raw=null}},store=new MessageDispatchStore(storage),service={async prepare(s,r){sends++;sent=r;throw Error('simulated transport')},async outcome(){throw Error('not used')}},controller=new MessageDispatchController(store,service,scope,null);
 await assert.rejects(controller.prepare(request),{code:'STORAGE_ERROR'});assert.equal(sends,0);assert.equal((await store.read(scope)).request.operation_key,a);assert.equal(controller.canOpen,false);
 await assert.rejects(controller.prepare({...request,operation_key:b}),{code:'OPERATION_PENDING'});assert.equal(controller.current.request.operation_key,a);assert.equal(sends,0);
 await assert.rejects(controller.prepare());assert.equal(sends,1);assert.deepEqual(sent,request);assert.equal((await store.read(scope)).request.operation_key,a);assert.equal(controller.canOpen,false);
});
