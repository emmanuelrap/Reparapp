import assert from 'node:assert/strict';
import test from 'node:test';
import { FollowupDraftStore, type FollowupDraft } from './followup-drafts';

const id='00000000-0000-4000-8000-000000000001';
const scope={actorId:id,businessId:id,jobId:id};
const common={business_id:id,job_id:id,operation_key:id,expected_job_version:2};
const base={job_id:id,job_version:2,status:'in_progress' as const,planned_delivery_date:null,delivered_on:null,created_at:'2026-10-12T12:00:00Z'};
const estimate:FollowupDraft={schema_version:1,action:'set_estimate',base,date:'2026-10-14',status:'in_progress',reason:'',pending:{...common,action:'set_estimate',planned_delivery_date:'2026-10-14'}};
const blocked:FollowupDraft={...estimate,action:'change_status',date:'',status:'blocked',reason:'Esperando pieza',pending:{...common,action:'change_status',status:'blocked',reason:'Esperando pieza',delivered_on:null}};
const delivered:FollowupDraft={...blocked,base:{...base,status:'completed'},date:'2026-10-15',status:'delivered',reason:'',pending:{...common,action:'change_status',status:'delivered',reason:null,delivered_on:'2026-10-15'}};
function setup(){const values=new Map<string,string>();const storage={async getItem(k:string){return values.get(k)??null;},async setItem(k:string,v:string){values.set(k,v);},async removeItem(k:string){values.delete(k);}};return {values,store:new FollowupDraftStore(storage)};}
const key=`followup-v1:supabase:${id}:${id}:${id}`;
test('inconsistent visible pending values are rejected without overwriting the capture',async()=>{
 for(const bad of [{...estimate,date:'2026-10-20'},{...blocked,status:'cancelled' as const},{...blocked,reason:'Otro motivo'},{...delivered,date:'2026-10-16'}]){
  const {store,values}=setup(),raw=JSON.stringify(bad);values.set(key,raw);
  await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
  await assert.rejects(store.write(scope,{...estimate,pending:null}),{code:'STORAGE_ERROR'});
  await assert.rejects(store.clear(scope,id),{code:'STORAGE_ERROR'});
  await assert.rejects(store.releasePending(scope,id),{code:'STORAGE_ERROR'});
  assert.equal(values.get(key),raw);
  const fresh=setup();await assert.rejects(fresh.store.write(scope,bad),{code:'STORAGE_ERROR'});assert.equal(fresh.values.size,0);
 }
});
test('equivalent normalized values and fields not sent by the action remain valid',async()=>{
 for(const draft of [{...estimate,date:' 2026-10-14 ',status:'blocked' as const,reason:'No enviado'},{...blocked,date:'texto no enviado',reason:' Esperando pieza '},{...delivered,date:' 2026-10-15 '}] ){
  const {store}=setup();await store.write(scope,draft);assert.deepEqual(await store.read(scope),draft);
 }
});
