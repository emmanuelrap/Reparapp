const test=require('node:test'),assert=require('node:assert/strict');
const {acquireMessageAuthority}=require('./message-authority.ts');
function locks(){const owners=new Set();return {owners,async request(name,_options,callback){if(owners.has(name))return callback(null);owners.add(name);try{return await callback({name})}finally{owners.delete(name)}}}}
test('authority is exclusive until released and release is idempotent',async()=>{const port=locks(),first=await acquireMessageAuthority(port,'job');await assert.rejects(acquireMessageAuthority(port,'job'),e=>e.code==='OPERATION_PENDING');first.release();first.release();await new Promise(resolve=>setImmediate(resolve));const second=await acquireMessageAuthority(port,'job');second.release();await new Promise(resolve=>setImmediate(resolve));assert.equal(port.owners.size,0)});
test('different scopes do not block each other',async()=>{const port=locks(),a=await acquireMessageAuthority(port,'a'),b=await acquireMessageAuthority(port,'b');assert.equal(port.owners.size,2);a.release();b.release();await new Promise(resolve=>setImmediate(resolve));assert.equal(port.owners.size,0)});
test('request errors are classified without granting authority',async()=>{for(const port of [{request(){throw Error('unavailable')}},{async request(){throw Error('unavailable')}}])await assert.rejects(acquireMessageAuthority(port,'job'),e=>e.code==='AUTHORITY_FAILED')});
test('lock request failure prevents storage writes and preparation',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
 let reads=0,writes=0,calls=0;const store=new MessageDispatchStore({async getItem(){reads++;return null},async setItem(){writes++},async removeItem(){}}),service={async prepare(){calls++},async outcome(){calls++}};
 const controller=new MessageDispatchController(store,service,scope,()=>acquireMessageAuthority({async request(){throw Error('denied')}},'job'));
 await assert.rejects(controller.prepare(request),e=>e.code==='AUTHORITY_FAILED');assert.deepEqual({reads,writes,calls,canOpen:controller.canOpen},{reads:0,writes:0,calls:0,canOpen:false});
});
test('retry after a rejected lock request prepares once and releases normally',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null};
 let raw=null,attempts=0,calls=0;const port=locks(),store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 const service={async prepare(_scope,r){calls++;assert.deepEqual(r,request);return {...entry,replayed:false}},async outcome(){throw Error('unexpected')}};
 const controller=new MessageDispatchController(store,service,scope,()=>acquireMessageAuthority({request(...args){if(++attempts===1)return Promise.reject(Error('denied'));return port.request(...args)}},'job'));
 await assert.rejects(controller.prepare(request),e=>e.code==='AUTHORITY_FAILED');assert.equal(raw,null);assert.equal(calls,0);
 await controller.prepare(request);assert.equal(calls,1);assert.equal(controller.canOpen,true);assert.equal((await store.read(scope)).request.content_text,'Ficticio');
 controller.invalidate();await new Promise(resolve=>setImmediate(resolve));assert.equal(port.owners.size,0);
});
test('controller retains authority through preparation and an in-flight opening',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},req={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null},at='2026-10-06T12:00:00Z';let raw=null,releaseEffect;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),port=locks(),authority=()=>acquireMessageAuthority(port,'job'),entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:at,channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null},service={async prepare(){return {...(entry),replayed:false}},async outcome(_s,_id,outcome){return {...entry,outcome,outcome_at:at}}};
 const first=new MessageDispatchController(store,service,scope,authority),second=new MessageDispatchController(store,service,scope,authority);await first.prepare(req);await second.restore();await assert.rejects(second.resolveWithoutOpening(),e=>e.code==='OPERATION_PENDING');assert.equal(first.canOpen,true);
 let invoked=false;const opening=first.open(()=>{invoked=true;return new Promise(resolve=>{releaseEffect=resolve})});assert.equal(invoked,true);first.invalidate();await assert.rejects(acquireMessageAuthority(port,'job'),e=>e.code==='OPERATION_PENDING');releaseEffect('unconfirmed');await opening;await new Promise(resolve=>setImmediate(resolve));const lease=await authority();lease.release();
});
test('unavailable authority blocks both local preparation and remote work',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts'),{ItemError}=require('../domain/job-items.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};let reads=0,writes=0,calls=0;const store=new MessageDispatchStore({async getItem(){reads++;return null},async setItem(){writes++},async removeItem(){}}),service={async prepare(){calls++},async outcome(){calls++}},controller=new MessageDispatchController(store,service,scope,()=>{throw new ItemError('AUTHORITY_UNAVAILABLE')});
 await assert.rejects(controller.prepare(request),e=>e.code==='AUTHORITY_UNAVAILABLE');assert.equal(reads,0);assert.equal(writes,0);assert.equal(calls,0);assert.equal(controller.canOpen,false);
});
test('older caller without an explicit authority policy fails closed before preparation',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
 let reads=0,writes=0,calls=0;const store=new MessageDispatchStore({async getItem(){reads++;return null},async setItem(){writes++},async removeItem(){}});
 const controller=new MessageDispatchController(store,{async prepare(){calls++;throw Error('unexpected')},async outcome(){calls++;throw Error('unexpected')}},scope);
 await assert.rejects(controller.prepare(request),e=>e.code==='AUTHORITY_UNAVAILABLE');assert.equal(reads,0);assert.equal(writes,0);assert.equal(calls,0);assert.equal(controller.canOpen,false);
});
test('missing authority policy preserves recovered outcomes without recording them',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
 const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null};
 for(const phase of ['armed','observed']){
  let raw=null,calls=0;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
  const original={request,entry,phase,outcome:phase==='observed'?'unconfirmed':null,synced:false};await store.write(scope,original);
  const controller=new MessageDispatchController(store,{async prepare(){calls++;throw Error('unexpected')},async outcome(){calls++;throw Error('unexpected')}},scope);
  await controller.restore();await assert.rejects(phase==='armed'?controller.resolveWithoutOpening():controller.sync(),e=>e.code==='AUTHORITY_UNAVAILABLE');
  assert.deepEqual(await store.read(scope),original);assert.equal(calls,0);assert.equal(controller.canOpen,false);
 }
});
test('invalidation while authority acquisition is pending never grants a late opening',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},req={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null},entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null};let raw=null,grant,released=0;const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),service={async prepare(){return {...(entry),replayed:false}},async outcome(){throw Error('unexpected')}},controller=new MessageDispatchController(store,service,scope,()=>new Promise(resolve=>{grant=resolve}));
 const preparing=controller.prepare(req);controller.invalidate();grant({release(){released++}});await assert.rejects(preparing,e=>e.code==='OPERATION_PENDING');assert.equal(controller.canOpen,false);assert.equal(released,1);assert.equal(await store.read(scope),null);
});
test('invalidation while the local intention is being saved prevents a late remote preparation',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},req={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};let raw=null,resume,started,calls=0;const writing=new Promise(resolve=>{started=resolve}),store=new MessageDispatchStore({async getItem(){return raw},async setItem(_k,v){raw=v;started();await new Promise(resolve=>{resume=resolve})},async removeItem(){raw=null}}),service={async prepare(){calls++;throw Error('unexpected')},async outcome(){throw Error('unexpected')}},controller=new MessageDispatchController(store,service,scope,null);
 const preparing=controller.prepare(req);await writing;controller.invalidate();resume();await assert.rejects(preparing,e=>e.code==='OPERATION_PENDING');assert.equal(calls,0);assert.equal(controller.canOpen,false);assert.equal((await store.read(scope)).phase,'preparing');
});
test('authority wait cannot change the requested preparation snapshot',async()=>{
 const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},artifact={name:'avance.mp4',mime:'video/mp4',media_id:id,page:null,total_pages:null,content_text:null},req={business_id:id,job_id:id,operation_key:id,channel:'file',phone:'',content_text:'Original',artifact},at='2026-10-06T12:00:00Z';let raw=null,grant,seen;
 const store=new MessageDispatchStore({async getItem(){return raw},async setItem(_key,value){raw=value},async removeItem(){raw=null}}),service={async prepare(_s,r){seen=r;return {...({id,business_id:id,job_id:id,actor_user_id:id,created_at:at,channel:r.channel,phone:r.phone,content_text:r.content_text,artifact:r.artifact,outcome:'prepared',outcome_at:null}),replayed:false}},async outcome(){throw Error('unexpected')}},controller=new MessageDispatchController(store,service,scope,()=>new Promise(resolve=>{grant=resolve}));
 const preparing=controller.prepare(req);req.content_text='Cambiado';artifact.media_id='00000000-0000-4000-8000-000000000002';grant({release(){}});await preparing;assert.equal(seen.content_text,'Original');assert.equal(seen.artifact.media_id,id);
});
