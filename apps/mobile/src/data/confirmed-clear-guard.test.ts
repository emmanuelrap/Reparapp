import assert from 'node:assert/strict';
import test from 'node:test';
import {PaymentDraftStore,emptyPayment} from './payment-drafts';
import {FollowupDraftStore,type FollowupDraft} from './followup-drafts';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,jobId:id};
const payment={...emptyPayment('2026-10-05'),amount:'1',method:'',pending:{business_id:id,job_id:id,operation_key:id,action:'record' as const,amount_cents:100,paid_on:'2026-10-05',method:null,note:null}};
const followup:FollowupDraft={schema_version:1,action:'set_estimate',base:{job_id:id,job_version:2,status:'in_progress',planned_delivery_date:null,delivered_on:null,created_at:'2026-10-01T12:00:00Z'},date:'2026-10-05',status:'in_progress',reason:'',pending:{business_id:id,job_id:id,operation_key:id,expected_job_version:2,action:'set_estimate',planned_delivery_date:'2026-10-05'}};
for(const [name,make,draft] of [['payment',(s:any)=>new PaymentDraftStore(s),payment],['followup',(s:any)=>new FollowupDraftStore(s),followup]] as const){
 test(`${name}: unkeyed cleanup cannot delete pending or malformed state`,async()=>{
  let raw:string|null=null;const storage={async getItem(){return raw},async setItem(_:string,v:string){raw=v},async removeItem(){raw=null}},store=make(storage);
  await store.write(scope,draft as never);const before=raw;assert.equal(await store.clear(scope),false);assert.equal(raw,before);assert.equal(await store.clear(scope,other),false);assert.equal(raw,before);
  raw='';await assert.rejects(store.clear(scope),{code:'STORAGE_ERROR'});assert.equal(raw,'');
  raw=before;assert.equal(await store.clear(scope,id),true);assert.equal(raw,null);
 });
}
