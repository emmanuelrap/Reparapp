import test from 'node:test';import assert from 'node:assert/strict';
import {CompletionActions} from './completion-action';import {MessageDrafts,type MessageDraft} from './customer-message';
import {defaultSettings} from '../domain/business-settings';import {decodeCompletionNotice} from '../domain/completion-notice';
import type {KeyValueStorage} from './storage';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',event='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
const scope={actorId:actor,businessId:biz,jobId:job};
const notice=decodeCompletionNotice({event_id:event,business_id:biz,job_id:job,job_version:3,created_by:actor,created_at:'2026-10-06T12:00:00Z',snapshot:{customer_name:'Cliente',phone:null,vehicle_description:'Versa',workshop_name:'Taller',settings:defaultSettings()},snapshot_mode:'at_completion',handling:null,handled_by:null,handled_at:null},biz,job);
const before:MessageDraft={phone:'3111234567',text:'Mi borrador',template:'progress',includeSummary:true,lastAttempt:null};
function storage(){const cells=new Map<string,string>();return {cells,getItem:async(k:string)=>cells.get(k)??null,setItem:async(k:string,v:string)=>{cells.set(k,v);},removeItem:async(k:string)=>{cells.delete(k);}};}
test('empty corrupt acknowledgement cannot be replaced or discarded as absent',async()=>{
 const local=storage(),key=`completion-action-v1:${actor}:${biz}:${job}`,drafts=new MessageDrafts(local);local.cells.set(key,'');let calls=0;
 const actions=new CompletionActions(local,drafts,{handle:async()=>{calls++;throw Error('unexpected');}});
 await assert.rejects(actions.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(actions.begin(scope,notice,'dismissed',op,null),{code:'STORAGE_ERROR'});await assert.rejects(actions.release(scope,op),{code:'STORAGE_ERROR'});
 assert.equal(calls,0);assert.equal(local.cells.get(key),'');
});
test('notice captures before acknowledgement; lost reply restores exact key without external effects',async()=>{
 const local=storage(),drafts=new MessageDrafts(local);await drafts.write(scope,before);let calls=0;
 const service={handle:async(_s:typeof scope,id:string,key:string)=>{calls++;assert.equal(id,event);assert.equal(key,op);assert.match((await drafts.read(scope))!.text,/Versa/);if(calls===1)throw Error('lost');return {...notice,handling:'used' as const,handled_by:actor,handled_at:'2026-10-06T12:00:01Z'};}};
 const actions=new CompletionActions(local,drafts,service);await assert.rejects(actions.begin(scope,notice,'used',op,before));assert.equal((await actions.read(scope))?.operationKey,op);
 const restored=new CompletionActions(local,drafts,service);await restored.retry(scope);assert.equal(calls,2);assert.equal(await restored.read(scope),null);
});
test('failed journal prevents changes; failed draft prevents acknowledgement; omission preserves draft',async()=>{
 const local=storage(),drafts=new MessageDrafts(local);await drafts.write(scope,before);let calls=0;const service={handle:async()=>{calls++;return {...notice,handling:'dismissed' as const,handled_by:actor,handled_at:'2026-10-06T12:00:01Z'};}};
 const broken={...local,setItem:async()=>{throw Error();}};await assert.rejects(new CompletionActions(broken,drafts,service).begin(scope,notice,'used',op,before));assert.equal(calls,0);assert.equal((await drafts.read(scope))?.text,before.text);
 const failingDrafts=new MessageDrafts(broken);const actions=new CompletionActions(local,failingDrafts,service);await assert.rejects(actions.begin(scope,notice,'used',op,before));assert.equal(calls,0);await actions.release(scope,op);
 await new CompletionActions(local,drafts,service).begin(scope,notice,'dismissed',op,before);assert.equal(calls,1);assert.equal((await drafts.read(scope))?.text,before.text);
});
test('recovery never overwrites a different capture; release retains it and scope is isolated',async()=>{
 const local=storage(),drafts=new MessageDrafts(local);await drafts.write(scope,before);let calls=0;const actions=new CompletionActions(local,drafts,{handle:async()=>{calls++;throw Error('network');}});
 await assert.rejects(actions.begin(scope,notice,'used',op,before));await drafts.write(scope,{...before,text:'Edición posterior'});
 await assert.rejects(actions.retry(scope),{code:'CAPTURE_CHANGED'});assert.equal(calls,1);assert.equal(await actions.read({...scope,actorId:biz}),null);
 await assert.rejects(actions.release(scope,event));await actions.release(scope,op);assert.equal((await drafts.read(scope))?.text,'Edición posterior');
});
test('uncertain acknowledgement cleanup retries original request and corrupt journal is not empty',async()=>{
 const local=storage(),drafts=new MessageDrafts(local);let removeFails=true,calls=0;const journal:KeyValueStorage={...local,removeItem:async(k)=>{if(removeFails)throw Error();await local.removeItem(k);}};
 const service={handle:async()=>{calls++;return {...notice,handling:'dismissed' as const,handled_by:actor,handled_at:'2026-10-06T12:00:01Z'};}};
 const actions=new CompletionActions(journal,drafts,service);await assert.rejects(actions.begin(scope,notice,'dismissed',op,null));removeFails=false;await actions.retry(scope);assert.equal(calls,2);
 local.cells.set(`completion-action-v1:${actor}:${biz}:${job}`,'{}');await assert.rejects(actions.read(scope));
});
