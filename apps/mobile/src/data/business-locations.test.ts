import test from 'node:test';import assert from 'node:assert/strict';
import {BusinessLocations} from './business-locations';import {SetupJournal} from './business-setup';
import {normalizeLocationRequest,decodeLocations,decodeLocationResult,decodeLifecycle,locationError,type LocationRequest} from '../domain/business-locations';
import {ItemError} from '../domain/job-items';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002',account='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
const scope={actorId:actor,businessId:biz};const request:LocationRequest={business_id:biz,operation_key:op,action:'create',name:'Centro de celulares',sector:'mobile',timezone:'America/Mazatlan'};
const result={ok:true,replayed:false,data:{business_id:biz,account_id:account,location_id:target,operation_key:op,action:'create'}};
const row={id:biz,name:'Principal',timezone:'America/Mazatlan',sector:'mobile',workers:2,accessible:true};
test('session change after local submission directs the user to preserve the attempt',()=>{
 const message=locationError(new ItemError('SESSION_CHANGED'));assert.match(message,/sesión cambió/i);assert.match(message,/conserva el intento/i);
});
const snapshot={business_id:biz,account_id:account,server_now:'2026-10-07T12:00:00Z',subscription:{account_id:account,plan_code:'business',period_end:'2026-11-07T12:00:00Z',max_locations:3,max_workers_per_location:5},used_locations:1,locations:[row],candidates:[]};
test('location form validates bounded fields, sector and timezone without owner or paid flags',()=>{
 assert.deepEqual(normalizeLocationRequest({...request,name:' Centro de celulares '}),request);
 for(const changes of [{name:''},{name:'a'.repeat(201)},{sector:'clinic'},{timezone:'Invalid/Zone'},{owner_id:actor},{paid:true}])assert.throws(()=>normalizeLocationRequest({...request,...changes} as LocationRequest),ItemError);
 const link:LocationRequest={business_id:biz,operation_key:op,action:'link',target_business_id:target,confirm_same_company:true};assert.deepEqual(normalizeLocationRequest(link),link);
 for(const changes of [{confirm_same_company:false},{target_business_id:biz},{unknown:true}])assert.throws(()=>normalizeLocationRequest({...link,...changes} as LocationRequest));
});
test('locations decode scope, account, roles, distinct rows and measured capacity',()=>{
 assert.equal(decodeLocations(snapshot,biz).locations[0].workers,2);
 assert.equal(decodeLocations({...snapshot,account_id:null,subscription:null,locations:[],used_locations:0},biz).subscription,null);
 for(const changes of [{business_id:target},{account_id:null},{used_locations:2},{locations:[row,row]},{locations:[{...row,workers:-1}]},{locations:[{...row,accessible:undefined}]},{locations:[{...row,accessible:false}]},{candidates:[{...row,accessible:undefined}]}])assert.throws(()=>decodeLocations({...snapshot,...changes},biz));
});
test('creation receipt matches original operation and link cannot return a different local',()=>{
 assert.equal(decodeLocationResult(result,request).location_id,target);
 for(const changes of [{business_id:target},{operation_key:target},{action:'link'},{location_id:biz},{account_id:'invalid'}])assert.throws(()=>decodeLocationResult({...result,data:{...result.data,...changes}},request));
 assert.throws(()=>decodeLocationResult({...result,data:{...result.data,action:'link'}},{business_id:biz,operation_key:op,action:'link',target_business_id:account,confirm_same_company:true}));
});
test('service validates actor before and after dispatch, scope and cancellation forwarding',async()=>{
 let calls=0;const controller=new AbortController();const port:WorkshopReadPort={read:async()=>({data:[],error:null}),rpc:async(name,r,signal)=>{calls++;assert.equal(name,'read_subscription_locations');assert.equal(signal,controller.signal);assert.deepEqual(r,{business_id:biz});return {data:snapshot,error:null};}};
 await assert.rejects(new BusinessLocations(port,async()=>target).read(scope),/ACCESS_DENIED/);assert.equal(calls,0);
 assert.equal((await new BusinessLocations(port,async()=>actor).read(scope,controller.signal)).used_locations,1);
 let actors=0;await assert.rejects(new BusinessLocations(port,async()=>++actors===1?actor:target).read(scope,controller.signal),/SESSION_CHANGED/);
 await assert.rejects(new BusinessLocations(port,async()=>actor).write(scope,{...request,business_id:target}),/ACCESS_DENIED/);
});
test('quota and field errors retain actionable classifications without raw provider text',async()=>{
 const service=(error:{code:string;message?:string;details?:string})=>new BusinessLocations({read:async()=>({data:[],error:null}),rpc:async()=>({data:null,error})},async()=>actor);
 await assert.rejects(service({code:'P0001',message:'WORKER_LIMIT_REACHED'}).write(scope,request),/WORKER_LIMIT_REACHED/);
 await assert.rejects(service({code:'P0001',message:'VALIDATION_ERROR',details:'timezone'}).write(scope,request),(e:unknown)=>e instanceof ItemError&&e.field==='timezone');
 await assert.rejects(service({code:'42883'}).read(scope),/SETUP_REQUIRED/);
 assert.match(locationError(new ItemError('SUBSCRIPTION_EXPIRED')),/datos actuales se conservan/);
});
test('persisted intention survives response loss and replays same key without creating another local',async()=>{
 const map=new Map<string,string>();const storage={getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};
 const journal=new SetupJournal(storage,normalizeLocationRequest,'locations');let calls=0;
 const service=new BusinessLocations({read:async()=>({data:[],error:null}),rpc:async(_name,r)=>{calls++;assert.deepEqual(r,request);if(calls===1)throw Error('response lost');return {data:{...result,replayed:true},error:null};}},async()=>actor);
 await journal.write(actor,request,biz);await assert.rejects(service.write(scope,request));
 assert.deepEqual(await new SetupJournal(storage,normalizeLocationRequest,'locations').read(actor,biz),request);
 await assert.rejects(journal.write(actor,{...request,operation_key:target},biz),/STORAGE_ERROR/);
 assert.equal(await journal.read(target,biz),null);assert.equal((await service.write(scope,(await journal.read(actor,biz))!)).location_id,target);
 await assert.rejects(journal.clear(actor,target,biz),/STORAGE_ERROR/);await journal.clear(actor,op,biz);assert.equal(await journal.read(actor,biz),null);
});
test('corrupt local intention and failed persistence stop before a new request',async()=>{
 const bad=new SetupJournal({getItem:async()=>'{bad',setItem:async()=>{},removeItem:async()=>{}},normalizeLocationRequest,'locations');await assert.rejects(bad.read(actor,biz),/STORAGE_ERROR/);
 const failed=new SetupJournal({getItem:async()=>null,setItem:async()=>{throw Error('disk full');},removeItem:async()=>{}},normalizeLocationRequest,'locations');await assert.rejects(failed.write(actor,request,biz),/STORAGE_ERROR/);
});
test('lifecycle request requires explicit confirmation, different target and bounded optimistic version',()=>{
 const close:LocationRequest={business_id:biz,operation_key:op,action:'close',target_business_id:target,expected_version:1,confirm:true};assert.deepEqual(normalizeLocationRequest(close),close);
 for(const change of [{confirm:false},{target_business_id:biz},{expected_version:0},{expected_version:1.2},{expected_version:1000000000},{paid:true}])assert.throws(()=>normalizeLocationRequest({...close,...change} as LocationRequest));
 assert.match(locationError(new ItemError('LOCATION_HAS_PENDING_WORK')),/reclamaciones abiertas/);
});
test('lifecycle read validates closed timestamp, versions, distinct rows and active source',()=>{
 const source={id:biz,name:'Principal',version:1,closed_at:null},closed={id:target,name:'Anterior',version:2,closed_at:'2026-10-07T12:00:00Z'};
 const input={business_id:biz,account_id:account,locations:[source,closed]};assert.equal(decodeLifecycle(input,biz).locations.length,2);
 for(const change of [{business_id:target},{account_id:null},{locations:[source,source]},{locations:[{...source,closed_at:'2026-10-07T12:00:00Z'}]},{locations:[source,{...closed,version:0}]},{locations:[source,{...closed,closed_at:'bad'}]}])assert.throws(()=>decodeLifecycle({...input,...change},biz));
});
test('lifecycle receipt is tied to target, expected version and confirmed state',()=>{
 const close:LocationRequest={business_id:biz,operation_key:op,action:'close',target_business_id:target,expected_version:1,confirm:true};
 const response={...result,data:{...result.data,action:'close',version:2,closed_at:'2026-10-07T12:00:00Z'}};
 assert.equal(decodeLocationResult(response,close).version,2);
 for(const changes of [{version:1},{closed_at:null},{location_id:account}])assert.throws(()=>decodeLocationResult({...response,data:{...response.data,...changes}},close));
 assert.throws(()=>decodeLocationResult({...response,data:{...response.data,action:'reopen'}},{...close,action:'reopen'}));
 assert.equal(decodeLocationResult({...response,data:{...response.data,action:'reopen',closed_at:null}},{...close,action:'reopen'}).closed_at,null);
});
test('lifecycle service routes separately and shared journal freezes closure across restart',async()=>{
 const close:LocationRequest={business_id:biz,operation_key:op,action:'close',target_business_id:target,expected_version:1,confirm:true};
 const map=new Map<string,string>(),storage={getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};
 const journal=new SetupJournal(storage,normalizeLocationRequest,'locations');await journal.write(actor,close,biz);
 const restored=await new SetupJournal(storage,normalizeLocationRequest,'locations').read(actor,biz);assert.deepEqual(restored,close);await assert.rejects(journal.write(actor,request,biz),/STORAGE_ERROR/);
 const service=new BusinessLocations({read:async()=>({data:[],error:null}),rpc:async(name,r)=>{assert.equal(name,'write_location_lifecycle');assert.deepEqual(r,close);return {data:{...result,data:{...result.data,action:'close',version:2,closed_at:'2026-10-07T12:00:00Z'}},error:null};}},async()=>actor);
 assert.equal((await service.write(scope,restored!)).action,'close');await journal.clear(actor,op,biz);
});
