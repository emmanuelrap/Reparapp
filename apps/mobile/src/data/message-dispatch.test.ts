import test from 'node:test';import assert from 'node:assert/strict';
import {MessageDispatchController,MessageDispatchStore,subscribeMessageDispatch} from './message-dispatch';
import type {MessageHistoryService} from './message-history';
import type {MessagePreparation,MessageHistoryEntry} from '../domain/message-history';
import {ChunkStorage} from './chunk-storage';
test('a stalled message store does not block a different work scope',async()=>{
 const other={...scope,jobId:'00000000-0000-4000-8000-000000000004'};let release!:()=>void,started!:()=>void;const blocked=new Promise<void>(resolve=>{started=resolve}),gate=new Promise<void>(resolve=>{release=resolve});
 const storage={async getItem(key:string){if(key.endsWith(scope.jobId)){started();await gate;}return null},async setItem(){},async removeItem(){}};const first=new MessageDispatchStore(storage),second=new MessageDispatchStore(storage);const pending=first.read(scope);await blocked;try{const result=await Promise.race([second.read(other).then(()=> 'done'),new Promise<string>(resolve=>setTimeout(()=>resolve('blocked'),80))]);assert.equal(result,'done');}finally{release();await pending;}
});
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003';
const scope={actorId:actor,businessId:biz,jobId:job},request:MessagePreparation={business_id:biz,job_id:job,operation_key:id,channel:'share',phone:'3111234567',content_text:'Exacto 🙂',artifact:null};
const at='2026-10-06T12:00:00Z';
const fileRequest:MessagePreparation={...request,channel:'file',phone:'',artifact:{name:'resumen.png',mime:'image/png',media_id:null,page:0,total_pages:1,content_text:'Exacto 🙂'}};
function fixture(){
 const map=new Map<string,string>();let failWrite=false,failOutcome=false,prepareCalls=0,outcomeCalls=0;
 const store=new MessageDispatchStore({async getItem(k){return map.get(k)??null;},async setItem(k,v){if(failWrite)throw Error();map.set(k,v);},async removeItem(k){map.delete(k);}});
 let entry:MessageHistoryEntry;
 const service:Pick<MessageHistoryService,'prepare'|'outcome'>={async prepare(s,r){prepareCalls++;assert.equal(s.actorId,actor);entry={id,business_id:r.business_id,job_id:r.job_id,actor_user_id:actor,created_at:at,channel:r.channel,phone:r.phone,content_text:r.content_text,artifact:r.artifact,outcome:'prepared',outcome_at:null};return {...(entry),replayed:false};},async outcome(_s,i,o){outcomeCalls++;assert.equal(i,id);if(failOutcome)throw Error();return {...entry,outcome:o,outcome_at:at};}};
 return {map,store,service,controller:new MessageDispatchController(store,service,scope,null),setWriteFail(v:boolean){failWrite=v;},setOutcomeFail(v:boolean){failOutcome=v;},counts:()=>({prepareCalls,outcomeCalls})};
}
test('opening, resolving and retrying an outcome notify matching instances after each operation',async()=>{
 const f=fixture(),seen:MessageDispatchController[]=[];const stop=subscribeMessageDispatch(scope,origin=>seen.push(origin));
 try{
  await f.controller.prepare(request);seen.length=0;f.setOutcomeFail(true);
  await assert.rejects(f.controller.open(async()=> 'unconfirmed'));assert.deepEqual(seen,[f.controller]);assert.equal((await f.store.read(scope))?.synced,false);
  const recovered=new MessageDispatchController(f.store,f.service,scope,null);await recovered.restore();seen.length=0;f.setOutcomeFail(false);await recovered.sync();assert.deepEqual(seen,[recovered]);assert.equal((await f.store.read(scope))?.synced,true);
  const g=fixture();await g.controller.prepare(request);seen.length=0;await g.controller.resolveWithoutOpening();assert.deepEqual(seen,[g.controller]);
 }finally{stop();}
});
test('preparation is durable before human action, invokes effect synchronously and consumes one permission',async()=>{
 const f=fixture();await f.controller.restore();await f.controller.prepare(request);assert.equal((await f.store.read(scope))?.phase,'armed');let calls=0;
 const pending=f.controller.open(async()=>{calls++;assert.equal(f.controller.canOpen,false);return 'unconfirmed';});assert.equal(calls,1);
 await assert.rejects(f.controller.open(async()=>{calls++;return 'unconfirmed';}));await pending;assert.equal(calls,1);assert.equal((await f.store.read(scope))?.synced,true);assert.deepEqual(f.counts(),{prepareCalls:1,outcomeCalls:1});
});
test('cancelling a prepared file never invokes sharing and preserves its exact snapshot',async()=>{
 const f=fixture();await f.controller.prepare(fileRequest);await f.controller.resolveWithoutOpening();
 assert.equal(f.controller.current?.outcome,'cancelled');assert.equal(f.controller.canOpen,false);
 assert.deepEqual((await f.store.read(scope))?.request,fileRequest);
 let effects=0;await assert.rejects(f.controller.open(async()=>{effects++;return 'downloaded';}));assert.equal(effects,0);
});
test('file selector cancellation or failure is observed once and retries only synchronize the outcome',async()=>{
 for(const failure of [false,true]){
  const f=fixture();await f.controller.prepare(fileRequest);f.setOutcomeFail(true);let effects=0;
  await assert.rejects(f.controller.open(async()=>{effects++;if(failure)throw new TypeError('Unavailable');return 'cancelled';}));
  assert.equal(effects,1);assert.equal(f.controller.canOpen,false);
  const restored=new MessageDispatchController(f.store,f.service,scope,null);await restored.restore();
  assert.equal(restored.current?.outcome,failure?'unconfirmed':'cancelled');assert.deepEqual(restored.current?.request,fileRequest);
  f.setOutcomeFail(false);await restored.sync();assert.equal(restored.current?.synced,true);assert.equal(effects,1);
 }
});
test('uncertain file preparation retries the original artifact and never invokes an external application',async()=>{
 const f=fixture();let fail=true;const seen:MessagePreparation[]=[];
 const c=new MessageDispatchController(f.store,{...f.service,async prepare(s,r){seen.push(r);if(fail)throw new TypeError('Connection');return f.service.prepare(s,r);}},scope,null);
 await assert.rejects(c.prepare(fileRequest));assert.equal(c.canOpen,false);
 fail=false;await c.prepare({...fileRequest,artifact:{...fileRequest.artifact!,content_text:'Changed'}});
 assert.deepEqual(seen,[fileRequest,fileRequest]);assert.deepEqual(c.current?.request,fileRequest);
 await c.resolveWithoutOpening();assert.equal(c.current?.outcome,'cancelled');
});
test('restoring armed state forbids opening; resolving uncertainty and outcome retries never repeat effect',async()=>{
 const f=fixture();await f.controller.prepare(request);
 const recovered=new MessageDispatchController(f.store,f.service,scope,null);await recovered.restore();assert.equal(recovered.canOpen,false);let calls=0;
 await assert.rejects(recovered.open(async()=>{calls++;return 'unconfirmed';}));f.setOutcomeFail(true);await assert.rejects(recovered.resolveWithoutOpening());
 assert.equal((await f.store.read(scope))?.outcome,'unconfirmed');assert.equal(calls,0);
 f.setOutcomeFail(false);await recovered.sync();assert.equal(recovered.current?.synced,true);assert.equal(calls,0);
});
test('remote preparation uncertainty reuses exact key and prevents editing/new intent until recovered',async()=>{
 const f=fixture();let seen:MessagePreparation[]=[];let fail=true;
 const service={...f.service,async prepare(s:typeof scope,r:MessagePreparation){seen.push(r);if(fail)throw Error();return f.service.prepare(s,r);}};
 const c=new MessageDispatchController(f.store,service,scope,null);await assert.rejects(c.prepare(request));assert.equal((await f.store.read(scope))?.phase,'preparing');
 fail=false;await c.prepare({...request,content_text:'Changed'});assert.deepEqual(seen,[request,request]);assert.equal(c.current?.request.content_text,request.content_text);
 await assert.rejects(c.prepare({...request,content_text:'Changed'}));await c.resolveWithoutOpening();assert.equal(c.current?.outcome,'cancelled');
});
test('failed storage before preparation blocks remote/effect; after effect recovery stays uncertain',async()=>{
 const f=fixture();f.setWriteFail(true);await assert.rejects(f.controller.prepare(request));assert.equal(f.counts().prepareCalls,0);
 f.setWriteFail(false);await f.controller.prepare(request);f.setWriteFail(true);let calls=0;await assert.rejects(f.controller.open(async()=>{calls++;return 'cancelled';}));assert.equal(calls,1);
 f.setWriteFail(false);const recovered=new MessageDispatchController(f.store,f.service,scope,null);await recovered.restore();assert.equal(recovered.canOpen,false);await recovered.resolveWithoutOpening();assert.equal(recovered.current?.outcome,'unconfirmed');
});
test('outcome RPC failure preserves observed value and new controllers synchronize it without external side effects',async()=>{
 const f=fixture();await f.controller.prepare(request);f.setOutcomeFail(true);await assert.rejects(f.controller.open(async()=>'cancelled'));
 const recovered=new MessageDispatchController(f.store,f.service,scope,null);await recovered.restore();assert.equal(recovered.current?.outcome,'cancelled');f.setOutcomeFail(false);await recovered.sync();assert.equal(recovered.current?.entry?.outcome,'cancelled');
 const foreign={...scope,actorId:id};assert.equal(await f.store.read(foreign),null);
 for(const k of f.map.keys())f.map.set(k,'{"phase":"armed"}');await assert.rejects(f.store.read(scope));
});
test('invalidation during remote preparation never grants a late opening permission',async()=>{
 const f=fixture();let release!:()=>void,entered!:()=>void;const started=new Promise<void>(resolve=>{entered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
 const service={...f.service,async prepare(s:typeof scope,r:MessagePreparation){entered();await gate;return f.service.prepare(s,r);}};
 const c=new MessageDispatchController(f.store,service,scope,null);const preparing=c.prepare(request);await started;c.invalidate();release();await preparing;assert.equal(c.canOpen,false);await c.resolveWithoutOpening();assert.equal(c.current?.outcome,'unconfirmed');
});
test('long escaped snapshots fit the scoped secure journal without duplicate content or widening ordinary drafts',async()=>{
 const f=fixture();let generation=0;const raw={async getItem(k:string){return f.map.get(k)??null;},async setItem(k:string,v:string){f.map.set(k,v);},async removeItem(k:string){f.map.delete(k);}};
 const store=new MessageDispatchStore(new ChunkStorage(raw,()=>String(++generation),8192));const c=new MessageDispatchController(store,f.service,scope,null);
 const large={...request,content_text:'\\'.repeat(400000)};await c.prepare(large);const restored=await store.read(scope);assert.equal(restored?.request.content_text,large.content_text);assert.equal(restored?.entry?.content_text,large.content_text);
 const normal=new ChunkStorage(raw,()=>String(++generation));await assert.rejects(normal.setItem('ordinary','x'.repeat(80001)));assert.ok([...f.map.values()].every(v=>Buffer.byteLength(v,'utf8')<2048));
});
