const test=require('node:test'),assert=require('node:assert/strict'),{MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
test('failed message journal read never replaces an existing preparation or dispatches',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',scope={actorId:actor,businessId:actor,jobId:actor},request={business_id:actor,job_id:actor,operation_key:a,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 let raw=null,fail=false,sends=0;const storage={async getItem(){if(fail)throw Error('read');return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}},store=new MessageDispatchStore(storage),service={async prepare(){sends++;throw Error('not allowed')},async outcome(){throw Error('not used')}};
 await store.write(scope,{request,entry:null,phase:'preparing',outcome:null,synced:false});const original=raw,controller=new MessageDispatchController(store,service,scope,null);fail=true;
 await assert.rejects(controller.prepare({...request,operation_key:b}),{code:'STORAGE_ERROR'});assert.equal(raw,original);assert.equal(sends,0);assert.equal(controller.canOpen,false);
 fail=false;await assert.rejects(controller.prepare({...request,operation_key:b}),{code:'OPERATION_PENDING'});assert.equal(controller.current.request.operation_key,a);assert.equal((await store.read(scope)).request.operation_key,a);assert.equal(sends,0);
});
