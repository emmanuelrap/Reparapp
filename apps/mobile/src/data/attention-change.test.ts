import test from 'node:test';import assert from 'node:assert/strict';
import {commitAttentionChange} from './attention-change';
import {AttentionJournal,AttentionService,type AttentionRequest} from './attention';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',op='00000000-0000-4000-8000-000000000003';
const scope={actorId:actor,businessId:biz};
const request:AttentionRequest={business_id:biz,job_id:job,operation_key:op,action:'create',notice_key:null,fingerprint:null,expected_revision:null,title:'Comprar pieza',scheduled_on:'2026-10-12'};
function fixture(){
 const values=new Map<string,string>(),sent:unknown[]=[],events:string[]=[];let transportFail=false,cleanupFail=false;
 const journal=new AttentionJournal({getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{events.push('journal');values.set(k,v);},removeItem:async k=>{events.push('clear');if(cleanupFail)throw Error('Local');values.delete(k);}});
 const service=new AttentionService({rpc:async(_name,r)=>{events.push('write');sent.push(r);if(transportFail)throw Error('Transport');return {error:null,data:{ok:true,replayed:sent.length>1,data:{business_id:biz,job_id:job,actor_id:actor,action:r.action,notice_key:r.notice_key??'manual:'+op}}};}} as WorkshopReadPort,async()=>actor);
 const options={prepare:async()=>{events.push('draft');},onPending:()=>{events.push('pending');},confirmed:async()=>{events.push('confirmed');}};
 return {journal,service,sent,events,options,failTransport:(v:boolean)=>{transportFail=v;},failCleanup:(v:boolean)=>{cleanupFail=v;}};
}
test('transport failure preserves exact intention; reread and retry resolve only after cleanup',async()=>{
 const f=fixture();f.failTransport(true);let successes=0;
 await assert.rejects(commitAttentionChange(scope,request,f.journal,f.service,f.options).then(()=>{successes++;}),{code:'REMOTE_ERROR'});
 assert.equal(successes,0);assert.deepEqual(f.events,['draft','journal','pending','write']);assert.deepEqual(await f.journal.read(scope),request);
 f.failTransport(false);await commitAttentionChange(scope,(await f.journal.read(scope))!,f.journal,f.service,f.options).then(()=>{successes++;});
 assert.deepEqual(f.sent,[request,request]);assert.equal(successes,1);assert.equal(await f.journal.read(scope),null);assert.deepEqual(f.events.slice(-6),['draft','journal','pending','write','confirmed','clear']);
});
test('receipt followed by local cleanup failure is not success; replay retains the operation key',async()=>{
 const f=fixture();f.failCleanup(true);let successes=0;
 await assert.rejects(commitAttentionChange(scope,request,f.journal,f.service,f.options).then(()=>{successes++;}),{code:'CONFIRMED_LOCAL_ERROR'});
 assert.equal(successes,0);assert.deepEqual(await f.journal.read(scope),request);
 f.failCleanup(false);await commitAttentionChange(scope,(await f.journal.read(scope))!,f.journal,f.service,f.options).then(()=>{successes++;});
 assert.equal(successes,1);assert.deepEqual(f.sent,[request,request]);assert.equal(await f.journal.read(scope),null);
});
test('draft confirmation failure retains intention and prevents success and journal cleanup',async()=>{
 const f=fixture();await assert.rejects(commitAttentionChange(scope,request,f.journal,f.service,{...f.options,confirmed:async()=>{throw Error('Draft');}}),{code:'CONFIRMED_LOCAL_ERROR'});
 assert.deepEqual(await f.journal.read(scope),request);assert.equal(f.events.includes('clear'),false);
});
test('invalid input and failed preparation dispatch nothing',async()=>{
 const f=fixture();await assert.rejects(commitAttentionChange(scope,{...request,title:''},f.journal,f.service,f.options),{code:'VALIDATION_ERROR'});
 assert.deepEqual(f.events,[]);await assert.rejects(commitAttentionChange(scope,request,f.journal,f.service,{...f.options,prepare:async()=>{throw Error('Local');}}));
 assert.deepEqual(f.sent,[]);assert.equal(await f.journal.read(scope),null);
});
for(const action of ['done','snooze'] as const)test(`${action} retry preserves notice, version, date and operation key`,async()=>{
 const f=fixture(),r:AttentionRequest={...request,action,title:null,notice_key:'manual:'+op,fingerprint:'1',expected_revision:2,scheduled_on:action==='snooze'?'2026-10-13':null};
 f.failTransport(true);await assert.rejects(commitAttentionChange(scope,r,f.journal,f.service,f.options),{code:'REMOTE_ERROR'});assert.deepEqual(await f.journal.read(scope),r);
 f.failTransport(false);await commitAttentionChange(scope,(await f.journal.read(scope))!,f.journal,f.service,f.options);assert.deepEqual(f.sent,[r,r]);assert.equal(await f.journal.read(scope),null);
});
