import test from 'node:test';
import assert from 'node:assert/strict';
import {AttentionService} from './attention';
import {BusinessSettingsService} from './business-settings';
import {ClaimInterventions} from './claim-interventions';
import {CompletionNoticeService} from './completion-notice';
import {MaterialReplacements} from './material-replacements';
import {VehicleCovers} from './vehicle-cover';
import {WarrantyClaims} from './warranty-claims';
import {BusinessLocations} from './business-locations';
import {Subscriptions} from './subscriptions';
import {WorkerTeamService} from './worker-team';
import type {WorkshopReadPort} from './workshop-read';

const actorId='00000000-0000-4000-8000-000000000011';
const businessId='00000000-0000-4000-8000-000000000001';
const jobId='00000000-0000-4000-8000-000000000002';
const scope={actorId,businessId,jobId};
type Actor=()=>Promise<string|null>;
type Run=(port:WorkshopReadPort,actor:Actor,signal:AbortSignal)=>Promise<unknown>;
const cases:Record<string,Run>={
 attention:(port,actor,signal)=>new AttentionService(port,actor).read(scope,null,signal),
 settings:(port,actor,signal)=>new BusinessSettingsService(port,actor).read(scope,signal),
 interventions:(port,actor,signal)=>new ClaimInterventions(port,actor).read(scope,signal),
 completion:(port,actor,signal)=>new CompletionNoticeService(port,actor).read(scope,signal),
 replacements:(port,actor,signal)=>new MaterialReplacements(port,actor).read(scope,signal),
 covers:(port,actor,signal)=>new VehicleCovers(port,actor).read(actorId,businessId,[],signal),
 claims:(port,actor,signal)=>new WarrantyClaims(port,actor).read(scope,signal),
 locations:(port,actor,signal)=>new BusinessLocations(port,actor).read(scope,signal),
 lifecycle:(port,actor,signal)=>new BusinessLocations(port,actor).lifecycle(scope,signal),
 subscription:(port,actor,signal)=>new Subscriptions(port,actor).read(scope,signal),
 team:(port,actor,signal)=>new WorkerTeamService(port,actor).read(scope,signal),
};
for(const [name,run] of Object.entries(cases))test(`${name}: cancellation during post-response identity lookup discards response`,async()=>{
 const controller=new AbortController();let checks=0,release!:()=>void,started!:()=>void,calls=0;
 const checking=new Promise<void>(resolve=>{started=resolve;});
 const actor:Actor=async()=>{if(++checks===2){started();await new Promise<void>(resolve=>{release=resolve;});}return actorId;};
 const port={rpc:async()=>{calls++;return {data:null,error:null};}} as unknown as WorkshopReadPort;
 const pending=run(port,actor,controller.signal);await checking;controller.abort();release();
 await assert.rejects(pending,{code:'REMOTE_ERROR'});assert.equal(calls,1);
});
for(const name of ['locations','lifecycle','subscription','team'])test(`${name}: already cancelled read does not call RPC`,async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const port={rpc:async()=>{calls++;return {data:null,error:null};}} as unknown as WorkshopReadPort;
 await assert.rejects(cases[name](port,async()=>actorId,controller.signal),{code:'REMOTE_ERROR'});
 assert.equal(calls,0);
});
for(const name of ['locations','lifecycle','subscription','team'])test(`${name}: cancellation after dispatch discards result`,async()=>{
 const controller=new AbortController();let release!:()=>void,started!:()=>void,calls=0;
 const dispatched=new Promise<void>(resolve=>{started=resolve;});
 const port={rpc:async()=>{calls++;started();await new Promise<void>(resolve=>{release=resolve;});return {data:null,error:null};}} as unknown as WorkshopReadPort;
 const pending=cases[name](port,async()=>actorId,controller.signal);await dispatched;controller.abort();release();
 await assert.rejects(pending,{code:'REMOTE_ERROR'});assert.equal(calls,1);
});
