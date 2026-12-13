import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SupabaseFollowup, decodeFollowupState } from './job-followup';
import { FollowupDraftStore, type FollowupDraft } from './followup-drafts';
import { normalizeFollowup } from '../domain/job-followup';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
const request=normalizeFollowup({business_id:id,job_id:id,operation_key:id,expected_job_version:2,action:'set_estimate',planned_delivery_date:'2026-10-07'});
const result={ok:true,replayed:false,data:{job_id:id,job_version:3,changed:true,status:'in_progress',planned_delivery_date:'2026-10-07',delivered_on:null}};
const state={job_id:id,job_version:2,status:'in_progress' as const,planned_delivery_date:null,delivered_on:null,created_at:'2026-10-05T12:00:00Z'};
function setup(){const values=new Map<string,string>();const storage={async getItem(k:string){return values.get(k)??null;},async setItem(k:string,v:string){values.set(k,v);},async removeItem(k:string){values.delete(k);}};return{values,storage,store:new FollowupDraftStore(storage)};}
const draft=():FollowupDraft=>({schema_version:1,action:'set_estimate',base:state,date:'2026-10-',status:'in_progress',reason:'',pending:null});
test('late estimate confirmation is rejected after identity changes and original intent remains recoverable',async()=>{
 const {store}=setup();await store.write(scope,{...draft(),date:'2026-10-07',pending:request});let actor:string|null=id,calls=0;
 const writer=new SupabaseFollowup({async actor(){return actor;},async update(sent){calls++;assert.deepEqual(sent,request);actor=null;return {data:result,error:null};}});
 await assert.rejects(writer.update(scope,request),{code:'AUTH_REQUIRED'});assert.deepEqual((await store.read(scope))?.pending,request);assert.equal(calls,1);
 actor=id;const recovered=new SupabaseFollowup({async actor(){return actor;},async update(sent){assert.deepEqual(sent,request);return {data:{...result,replayed:true},error:null};}});
 assert.equal((await recovered.update(scope,request)).job_version,3);await store.clear(scope,request.operation_key);assert.equal(await store.read(scope),null);
});
test('a different signed-in account is distinguished from a signed-out session',async()=>{
 let actor:string|null=id;const writer=new SupabaseFollowup({async actor(){return actor;},async update(){actor=other;return {data:result,error:null};}});
 await assert.rejects(writer.update(scope,request),{code:'SESSION_CHANGED'});
});

test('followup validates effect, version, calendar dates and exact target before accepting confirmation',async()=>{
 const writer=new SupabaseFollowup({async actor(){return id;},async update(){return{data:result,error:null};}});
 assert.equal((await writer.update(scope,request)).job_version,3);
 for(const change of [{job_id:other},{job_version:2},{changed:undefined},{planned_delivery_date:null},{delivered_on:'2026-02-30'},{status:'made_up'},{status:'completed',delivered_on:'2026-10-05'}]){
  const broken=new SupabaseFollowup({async actor(){return id;},async update(){return{data:{...result,data:{...result.data,...change}},error:null};}});
  await assert.rejects(broken.update(scope,request),{code:'INVALID_DATA'});
 }
});
test('authenticated actor and tenant scope checked before sending, no arbitrary provider error leaked',async()=>{
 let calls=0;const writer=new SupabaseFollowup({async actor(){return other;},async update(){calls++;return{data:result,error:null};}});
 await assert.rejects(writer.update(scope,request),{code:'AUTH_REQUIRED'});
 await assert.rejects(writer.update({...scope,businessId:other},request),{code:'ACCESS_DENIED'});assert.equal(calls,0);
 const bad=new SupabaseFollowup({async actor(){return id;},async update(){throw Error('provider details');}});await assert.rejects(bad.update(scope,request),{code:'REMOTE_ERROR'});
});
test('setup and definitive conflict distinguished from uncertain network failure',async()=>{
 for(const [error,code] of [[{code:'42883'},'SETUP_REQUIRED'],[{code:'P0001',message:'VERSION_CONFLICT'},'VERSION_CONFLICT'],[{code:'500',message:'private data'},'REMOTE_ERROR']] as const){
  const writer=new SupabaseFollowup({async actor(){return id;},async update(){return{data:null,error};}});await assert.rejects(writer.update(scope,request),{code});
 }
});
test('partial capture and frozen intent survive restart, eager serialization and scoped recovery',async()=>{
 const {store,storage}=setup();const d=draft();const writing=store.write(scope,d);d.date='later';await writing;
 assert.equal((await new FollowupDraftStore(storage).read(scope))?.date,'2026-10-');
 d.date='2026-10-07';d.pending=request;await store.write(scope,d);assert.deepEqual((await store.read(scope))?.pending,request);
 for(const s of [{...scope,actorId:other},{...scope,jobId:other},{...scope,businessId:other}])assert.equal(await store.read(s),null);
});
test('late receipt cleanup never erases replacement draft; storage failure and invalid frozen scope fail closed',async()=>{
 const {store,storage,values}=setup();await store.write(scope,{...draft(),date:'2026-10-07',pending:request});await store.clear(scope,other);assert.ok(await store.read(scope));await store.clear(scope,id);assert.equal(await store.read(scope),null);
 await store.write(scope,draft());await store.clear(scope,id);assert.ok(await store.read(scope));
 await assert.rejects(store.write(scope,{...draft(),pending:{...request,job_id:other}}),{code:'STORAGE_ERROR'});assert.ok(await store.read(scope));
 const key=[...values.keys()][0];values.set(key,JSON.stringify({...draft(),pending:{...request,job_id:other}}));await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
 const broken=new FollowupDraftStore({...storage,async setItem(){throw Error();}});await assert.rejects(broken.write(scope,draft()),{code:'STORAGE_ERROR'});
});
test('malformed baseline, version and delivery date cannot silently become a fresh capture',async()=>{
 const {store,values}=setup();for(const change of [{status:'invalid'},{job_version:0},{delivered_on:'2026-10-05'},{created_at:'bad'}]){
  values.clear();await store.write(scope,draft());const key=[...values.keys()][0];values.set(key,JSON.stringify({...draft(),base:{...state,...change}}));await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
 }
 assert.throws(()=>decodeFollowupState({...state,planned_delivery_date:'2026-02-30'}),{code:'INVALID_DATA'});
 values.clear();assert.equal(await store.read(scope),null);
});
