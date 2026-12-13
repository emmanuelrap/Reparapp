import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attemptMessageShare,MessageDrafts,readCustomerSummary,type MessageDraft} from './customer-message';
import {actor,id,detail,item,payments} from '../test-fixtures/customer-message';
import type {WorkshopReader} from './workshop-read';
const scope={actorId:actor,businessId:id,jobId:id};
const d:MessageDraft={phone:'3111234567',text:'Mi mensaje',template:'progress',includeSummary:true,lastAttempt:{at:'2026-10-06T12:00:00Z',phone:'3111234567',text:'Mi mensaje\nResumen preparado',channel:'whatsapp',outcome:'prepared'}};
test('message drafts survive new store instances, isolate scope, keep exact prepared content and fail corrupt data',async()=>{
 const map=new Map<string,string>();const storage={async getItem(k:string){return map.get(k)??null;},async setItem(k:string,v:string){map.set(k,v);},async removeItem(k:string){map.delete(k);}};
 const store=new MessageDrafts(storage);await store.write(scope,d);assert.deepEqual(await new MessageDrafts(storage).read(scope),d);
 for(const other of [{...scope,actorId:id},{...scope,businessId:actor},{...scope,jobId:actor}])assert.equal(await store.read(other),null);
 for(const key of map.keys())map.set(key,'{"text":"corrupt"}');await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
 await store.clear(scope);assert.equal(await store.read(scope),null);
});
test('draft persistence failures are surfaced before an external effect could be attempted',async()=>{
 const store=new MessageDrafts({async getItem(){throw Error();},async setItem(){throw Error();},async removeItem(){throw Error();}});
 await assert.rejects(store.write(scope,d),{code:'STORAGE_ERROR'});await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
 let calls=0;await assert.rejects(attemptMessageShare(store,scope,d,'Prepared','share',async()=>{calls++;return'unconfirmed';}),{code:'STORAGE_ERROR'});assert.equal(calls,0);
});
test('external attempts persist preview before opening, preserve ambiguity/failure and never infer sent',async()=>{
 let value:string|null=null;const store=new MessageDrafts({async getItem(){return value;},async setItem(_k,v){value=v;},async removeItem(){value=null;}});
 const next=await attemptMessageShare(store,scope,d,'Exact preview','whatsapp',async()=>{assert.equal((await store.read(scope))?.lastAttempt?.text,'Exact preview');assert.equal((await store.read(scope))?.lastAttempt?.outcome,'prepared');return'opened';});
 assert.equal(next.lastAttempt?.outcome,'opened');
 await assert.rejects(attemptMessageShare(store,scope,d,'Retry preview','share',async()=>{throw Error('external');}));assert.equal((await store.read(scope))?.lastAttempt?.text,'Retry preview');assert.equal((await store.read(scope))?.lastAttempt?.outcome,'unconfirmed');
 const cancelled=await attemptMessageShare(store,scope,d,'Preview','share',async()=>'cancelled');assert.equal(cancelled.lastAttempt?.outcome,'cancelled');
});
test('summary brackets commercial/contact versions and passes abort signals without mutating',async()=>{
 let calls=0,changed=false;
 const reader:Pick<WorkshopReader,'detail'|'jobItems'|'payments'|'followup'>={async detail(a,b,j,signal){assert.equal(a,actor);assert.equal(b,id);assert.equal(j,id);assert.ok(signal);calls++;return calls%2===0&&changed?{...detail,customer:{...detail.customer,version:2}}:detail;},async jobItems(){return[item];},async payments(){return payments;},async followup(){return {job_id:id,job_version:1,status:detail.job.status,planned_delivery_date:null,delivered_on:null,created_at:detail.job.created_at};}};
 assert.match((await readCustomerSummary(reader,scope,'Taller',new AbortController().signal)).text,/Radiador/);
 changed=true;await assert.rejects(readCustomerSummary(reader,scope,'Taller',new AbortController().signal),{code:'SUMMARY_CHANGED'});
 const abort=new AbortController();abort.abort();await assert.rejects(readCustomerSummary(reader,scope,'Taller',abort.signal));
});
test('cancelled summary does not start later stages when an underlying reader ignores abort',async()=>{
 for(const phase of ['detail','parallel'] as const){
  const controller=new AbortController();let detailCalls=0,followupCalls=0;
  const reader:Pick<WorkshopReader,'detail'|'jobItems'|'payments'|'followup'>={
   async detail(){detailCalls++;if(phase==='detail')controller.abort();return detail;},
   async jobItems(){if(phase==='parallel')controller.abort();return [item];},
   async payments(){return payments;},
   async followup(){followupCalls++;return {job_id:id,job_version:1,status:detail.job.status,planned_delivery_date:null,delivered_on:null,created_at:detail.job.created_at};},
  };
  await assert.rejects(readCustomerSummary(reader,scope,'Taller',controller.signal),{code:'REMOTE_ERROR'});
  assert.equal(detailCalls,1);assert.equal(followupCalls,phase==='detail'?0:1);
 }
});
