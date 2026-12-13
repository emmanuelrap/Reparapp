const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
const {MessageHistoryService}=require('./message-history.ts');
const {createWorkshopReadPort}=require('./supabase-workshop-port.ts');

test('preparación sin respuesta recupera control y conserva la intención para el reintento', async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const id='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002';
 const scope={actorId:id,businessId:id,jobId:id};
 const request={business_id:id,job_id:id,operation_key:op,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 let raw=null,calls=0,finish,firstSignal,started;
 const requestStarted=new Promise(resolve=>{started=resolve});
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const client={rpc(){calls++;return {abortSignal(signal){if(calls===1){firstSignal=signal;started();return new Promise(resolve=>{finish=resolve})}return Promise.resolve({data:null,error:{code:'OTHER'}})}}}};
 const store=new MessageDispatchStore(storage),service=new MessageHistoryService(createWorkshopReadPort(client),async()=>id);
 const first=new MessageDispatchController(store,service,scope,null),second=new MessageDispatchController(store,service,scope,null);
 await first.restore();await second.restore();
 const pending=first.prepare(request).catch(e=>e);await requestStarted;
 t.mock.timers.tick(30000);const error=await pending;
 assert.equal(error.code,'UNAVAILABLE');assert.equal(firstSignal.aborted,true);assert.equal(first.canOpen,false);
 assert.equal((await store.read(scope)).request.operation_key,op);
 finish({data:{ok:true},error:null});await Promise.resolve();
 assert.equal(first.canOpen,false);assert.equal((await store.read(scope)).phase,'preparing');
 const stale=await second.prepare({...request,operation_key:'00000000-0000-4000-8000-000000000003'}).catch(e=>e);
 assert.equal(stale.code,'OPERATION_PENDING');assert.equal(calls,1);
 const retry=await second.prepare().catch(e=>e);
 assert.equal(retry.code,'REMOTE_ERROR');assert.equal(calls,2);assert.equal((await store.read(scope)).request.operation_key,op);
});
