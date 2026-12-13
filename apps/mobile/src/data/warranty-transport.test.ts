import test from 'node:test';
import assert from 'node:assert/strict';
import {WarrantyClaims} from './warranty-claims';
import {ClaimInterventions} from './claim-interventions';
import {MaterialReplacements} from './material-replacements';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011';
const scope={actorId:actor,businessId:'00000000-0000-4000-8000-000000000001',jobId:'00000000-0000-4000-8000-000000000002'};
for(const Service of [WarrantyClaims,ClaimInterventions,MaterialReplacements]){
 test(`${Service.name} normalizes a thrown transport failure`,async()=>{
  const service=new Service({rpc:async()=>{throw new TypeError('Synthetic private transport detail');}} as unknown as WorkshopReadPort,async()=>actor);
  await assert.rejects(service.read(scope),{code:'REMOTE_ERROR',message:'REMOTE_ERROR'});
 });
 test(`${Service.name} does not dispatch an already aborted read`,async()=>{
  let calls=0;
  const service=new Service({rpc:async()=>{calls++;return {data:{entries:[]},error:null};}} as unknown as WorkshopReadPort,async()=>actor);
  const controller=new AbortController();controller.abort();
  await assert.rejects(service.read(scope,controller.signal),{code:'REMOTE_ERROR'});
  assert.equal(calls,0);
 });
 test(`${Service.name} rejects a response aborted while in flight`,async()=>{
  const controller=new AbortController();
  const service=new Service({rpc:async()=>{controller.abort();return {data:{entries:[]},error:null};}} as unknown as WorkshopReadPort,async()=>actor);
  await assert.rejects(service.read(scope,controller.signal),{code:'REMOTE_ERROR'});
 });
}
