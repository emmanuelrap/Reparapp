const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
const {MessageHistoryService}=require('./message-history.ts');

test('una preparación repetida no concede una segunda apertura',async()=>{
 const id='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002';
 const scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:op,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:request.content_text,artifact:null,outcome:'prepared',outcome_at:null};
 for(const replayed of [false,true]){
  let raw=null,effects=0;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
  const service=new MessageHistoryService({async rpc(){return {data:{ok:true,replayed,data:entry},error:null}}},async()=>id);
  const controller=new MessageDispatchController(store,service,scope,null);await controller.prepare(request);
  assert.equal(controller.canOpen,!replayed);assert.equal((await store.read(scope)).phase,'armed');
  if(replayed)await assert.rejects(controller.open(async()=>{effects++;return 'unconfirmed'}));
  assert.equal(effects,0);controller.invalidate();
 }
});

test('respuesta perdida se recupera sin repetir la apertura',async()=>{
 const id='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002';
 const scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:op,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:request.content_text,artifact:null,outcome:'prepared',outcome_at:null};
 let raw=null,calls=0;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 const service=new MessageHistoryService({async rpc(){if(++calls===1)throw Error('respuesta perdida');return {data:{ok:true,replayed:true,data:entry},error:null}}},async()=>id);
 const controller=new MessageDispatchController(store,service,scope,null);await assert.rejects(controller.prepare(request));await controller.prepare();
 assert.equal(calls,2);assert.equal(controller.canOpen,false);assert.equal((await store.read(scope)).request.operation_key,op);assert.equal((await store.read(scope)).phase,'armed');
});

test('el adaptador rechaza una respuesta sin indicador de repetición',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
 const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 let raw=null;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 const service=new MessageHistoryService({async rpc(){return {data:{ok:true,data:{}},error:null}}},async()=>id);
 const controller=new MessageDispatchController(store,service,scope,null);
 await assert.rejects(controller.prepare(request),e=>e.code==='INVALID_DATA');assert.equal(controller.canOpen,false);assert.equal((await store.read(scope)).phase,'preparing');
});

test('el controlador tampoco concede apertura si otro proveedor omite el indicador',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
 const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:request.content_text,artifact:null,outcome:'prepared',outcome_at:null};
 let raw=null;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 const controller=new MessageDispatchController(store,{async prepare(){return entry},async outcome(){throw Error('unexpected')}},scope,null);
 await controller.prepare(request);assert.equal(controller.canOpen,false);assert.equal((await store.read(scope)).phase,'armed');
});

test('si la primera solicitud falla antes de registrar, el reintento nuevo sí permite abrir',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
 const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Texto ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:request.content_text,artifact:null,outcome:'prepared',outcome_at:null};
 let raw=null,calls=0;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 const service=new MessageHistoryService({async rpc(){if(++calls===1)throw Error('sin conexión');return {data:{ok:true,replayed:false,data:entry},error:null}}},async()=>id);
 const controller=new MessageDispatchController(store,service,scope,null);await assert.rejects(controller.prepare(request));
 await controller.prepare();assert.equal(calls,2);assert.equal(controller.canOpen,true);assert.equal((await store.read(scope)).request.operation_key,id);controller.invalidate();
});
