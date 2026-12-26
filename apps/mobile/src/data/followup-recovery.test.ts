import assert from 'node:assert/strict';
import test from 'node:test';
import {FollowupDraftStore,type FollowupDraft} from './followup-drafts';
import {AttentionJournal,type AttentionRequest} from './attention';
const actor='00000000-0000-4000-8000-000000000001',biz='00000000-0000-4000-8000-000000000002',job='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
const scope={actorId:actor,businessId:biz,jobId:job};
const draft:FollowupDraft={schema_version:1,action:'set_estimate',base:{job_id:job,job_version:2,status:'in_progress',planned_delivery_date:null,delivered_on:null,created_at:'2026-10-12T12:00:00Z'},date:'2026-10-14',status:'in_progress',reason:'',pending:{business_id:biz,job_id:job,operation_key:op,expected_job_version:2,action:'set_estimate',planned_delivery_date:'2026-10-14'}};
function storage(){const values=new Map<string,string>();return {values,async getItem(k:string){return values.get(k)??null;},async setItem(k:string,v:string){values.set(k,v);},async removeItem(k:string){values.delete(k);}};}
test('invalid followup writes never replace the existing capture or frozen intent',async()=>{
 const raw=storage(),store=new FollowupDraftStore(raw);await store.write(scope,draft);const before=[...raw.values.entries()];
 const invalid:FollowupDraft[]=[{...draft,pending:{...draft.pending!,business_id:actor}},{...draft,pending:{...draft.pending!,job_id:actor}},{...draft,base:{...draft.base,job_id:actor}},{...draft,pending:{...draft.pending!,expected_job_version:3}},{...draft,base:{...draft.base,created_at:'bad'}}];
 for(const value of invalid){await assert.rejects(store.write(scope,value),{code:'STORAGE_ERROR'});assert.deepEqual([...raw.values.entries()],before);assert.deepEqual(await new FollowupDraftStore(raw).read(scope),draft);}
});
test('receipt cleanup does not erase a corrupt followup snapshot merely matching its operation key',async()=>{
 const raw=storage(),store=new FollowupDraftStore(raw);await store.write(scope,draft);const key=[...raw.values.keys()][0];const corrupt=JSON.stringify({pending:draft.pending});raw.values.set(key,corrupt);
 await assert.rejects(store.clear(scope,op),{code:'STORAGE_ERROR'});assert.equal(raw.values.get(key),corrupt);
});
test('empty followup capture cannot be mistaken for absence or deleted',async()=>{const raw=storage(),store=new FollowupDraftStore(raw),key=`followup-v1:supabase:${actor}:${biz}:${job}`,plain={...draft,pending:null};raw.values.set(key,'');for(const operation of [()=>store.read(scope),()=>store.write(scope,plain),()=>store.writeIfUnchanged(scope,null,plain),()=>store.releasePending(scope,op),()=>store.discardIfUnchanged(scope,plain),()=>store.replaceIfUnchanged(scope,plain,plain),()=>store.clear(scope),()=>store.clear(scope,op)]){await assert.rejects(operation(),{code:'STORAGE_ERROR'});assert.equal(raw.values.get(key),'');}});
test('followup discard freezes the expected capture at invocation',async()=>{const raw=storage(),store=new FollowupDraftStore(raw),plain={...draft,pending:null};await store.write(scope,plain);const removal=store.discardIfUnchanged(scope,plain);plain.reason='Modificada después';assert.equal(await removal,true);});
test('reminder journal captures the call-time intention even while a queued read is pending',async()=>{
 const raw=storage();let release!:()=>void,entered!:()=>void;const started=new Promise<void>(resolve=>{entered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
 const journal=new AttentionJournal({...raw,async getItem(k){entered();await gate;return raw.getItem(k);}});
 const request:AttentionRequest={business_id:biz,job_id:job,operation_key:op,action:'create',notice_key:null,fingerprint:null,expected_revision:null,title:'Comprar pieza',scheduled_on:'2026-10-14'};
 const original={...request},reading=journal.read(scope);await started;const saving=journal.save(scope,request);request.title='Otro borrador';request.scheduled_on='2026-10-20';release();await reading;await saving;
 assert.deepEqual(await new AttentionJournal(raw).read(scope),original);
});
