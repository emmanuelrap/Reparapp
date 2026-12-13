import test from 'node:test';import assert from 'node:assert/strict';
import {ClaimJournal,type ClaimRequest} from './warranty-claims';
import {InterventionJournal,type InterventionRequest} from './claim-interventions';
import {ReplacementJournal,type ReplacementRequest} from './material-replacements';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
const claim:ClaimRequest={business_id:id,job_id:id,operation_key:id,action:'create',claim_id:null,item_id:id,expected_version:null,problem:'Falla',status:'received',resolution:null};
const intervention:InterventionRequest={business_id:id,job_id:id,claim_id:id,expected_version:1,operation_key:id};
const replacement:ReplacementRequest={business_id:id,job_id:id,claim_id:id,item_id:id,operation_key:id};
for(const [name,Factory,input] of [['claim',ClaimJournal,claim],['intervention',InterventionJournal,intervention],['replacement',ReplacementJournal,replacement]] as const){
 test(`${name}: empty persisted intention cannot be replaced or cleared`,async()=>{let value:string|null='',writes=0,removes=0;const journal=new Factory({getItem:async()=>value,setItem:async(_k,v)=>{writes++;value=v;},removeItem:async()=>{removes++;value=null;}});await assert.rejects(journal.read(scope),{code:'STORAGE_ERROR'});await assert.rejects((journal.save as (s:typeof scope,r:typeof input)=>Promise<void>)(scope,input),{code:'STORAGE_ERROR'});await assert.rejects(journal.clear(scope,id),{code:'STORAGE_ERROR'});assert.equal(value,'');assert.equal(writes,0);assert.equal(removes,0);});
 test(`${name}: absent intention does not invoke removal`,async()=>{let removes=0;const journal=new Factory({getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{removes++;}});await journal.clear(scope,id);assert.equal(removes,0);});
 test(`${name}: queued preparation captures the invocation-time request`,async()=>{let value:string|null=null;const journal=new Factory({getItem:async()=>value,setItem:async(_k,v)=>{value=v;},removeItem:async()=>{value=null;}});const request={...input};const saving=(journal.save as (s:typeof scope,r:typeof input)=>Promise<void>)(scope,request);request.operation_key='00000000-0000-4000-8000-000000000002';await saving;assert.equal((await journal.read(scope))?.operation_key,id);});
}
