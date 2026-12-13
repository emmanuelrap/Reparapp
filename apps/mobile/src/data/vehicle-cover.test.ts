import assert from 'node:assert/strict';
import {test} from 'node:test';
import {VehicleCovers,CoverDrafts} from './vehicle-cover';
import type {KeyValueStorage} from './storage';
const id='00000000-0000-4000-8000-000000000001',actor='00000000-0000-4000-8000-000000000002';
const scope={businessId:id,actorId:actor,vehicleId:id},request={business_id:id,vehicle_id:id,operation_key:id,media_id:null,expected_version:0};
test('cover batch deduplicates vehicle ids and requires all distinct scoped rows',async()=>{
 let response:unknown={business_id:id,items:[{business_id:id,vehicle_id:id,version:0,media:null}]};
 const service=new VehicleCovers({read:async()=>({data:[],error:null}),rpc:async(name,r)=>{assert.equal(name,'read_vehicle_covers');assert.deepEqual(r.vehicle_ids,[id]);return{data:response,error:null};}},async()=>actor);
 assert.equal((await service.read(actor,id,[id,id])).length,1);
 for(const bad of [{business_id:actor,items:[]},{business_id:id,items:[]},{business_id:id,items:[{business_id:id,vehicle_id:actor,version:0,media:null}]}]){response=bad;await assert.rejects(service.read(actor,id,[id]));}
 await assert.rejects(service.read(id,id,[id]),{code:'ACCESS_DENIED'});
});
test('cover write confirmation requires exact vehicle, media id, changed/version and replay envelope',async()=>{
 let response:unknown={ok:true,replayed:false,data:{business_id:id,vehicle_id:id,media_id:null,version:0,changed:false}};
 const service=new VehicleCovers({read:async()=>({data:[],error:null}),rpc:async()=>({data:response,error:null})},async()=>actor);
 assert.equal((await service.write(scope,request)).changed,false);
 for(const bad of [{business_id:id,vehicle_id:actor,media_id:null,version:0,changed:false},{business_id:id,vehicle_id:id,media_id:actor,version:0,changed:false},{business_id:id,vehicle_id:id,media_id:null,version:1,changed:false}]){response={ok:true,replayed:true,data:bad};await assert.rejects(service.write(scope,request),{code:'INVALID_DATA'});}
});
test('cover pending request restores across instances and remains isolated by actor and vehicle',async()=>{
 const map=new Map<string,string>();const storage:KeyValueStorage={async getItem(k){return map.get(k)??null;},async setItem(k,v){map.set(k,v);},async removeItem(k){map.delete(k);}};
 const d=new CoverDrafts(storage);await d.write(scope,request);assert.deepEqual(await new CoverDrafts(storage).read(scope),request);
 assert.equal(await d.read({...scope,actorId:id}),null);assert.equal(await d.read({...scope,vehicleId:actor}),null);await d.clear(scope,request.operation_key);assert.equal(await d.read(scope),null);
});
test('empty or crossed-scope cover intent is never overwritten or cleared',async()=>{
 for(const invalid of ['',JSON.stringify({...request,vehicle_id:actor})]){let value:string|null=invalid,writes=0,removes=0;const d=new CoverDrafts({async getItem(){return value;},async setItem(_k,v){writes++;value=v;},async removeItem(){removes++;value=null;}});await assert.rejects(d.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(d.write(scope,request),{code:'STORAGE_ERROR'});await assert.rejects(d.clear(scope,request.operation_key),{code:'STORAGE_ERROR'});assert.equal(value,invalid);assert.equal(writes,0);assert.equal(removes,0);}
});
test('clearing an absent cover intent does not invoke removal',async()=>{let removes=0;const d=new CoverDrafts({async getItem(){return null;},async setItem(){},async removeItem(){removes++;}});assert.equal(await d.clear(scope,id),false);assert.equal(removes,0);});
test('cover responses are not accepted after authentication changes',async()=>{let current:string|null=actor,calls=0;const service=new VehicleCovers({read:async()=>({data:[],error:null}),rpc:async(name)=>{calls++;current=id;return {data:name==='write_vehicle_cover'?{ok:true,replayed:false,data:{business_id:id,vehicle_id:id,media_id:null,version:0,changed:false}}:{business_id:id,items:[{business_id:id,vehicle_id:id,version:0,media:null}]},error:null};}},async()=>current);await assert.rejects(service.read(actor,id,[id]),{code:'ACCESS_DENIED'});current=actor;await assert.rejects(service.write(scope,request),{code:'ACCESS_DENIED'});assert.equal(calls,2);});
test('cover reads honor cancellation before and after transport and sanitize network failures',async()=>{let calls=0,abortDuring=false;const controller=new AbortController(),early=new AbortController();early.abort();const service=new VehicleCovers({read:async()=>({data:[],error:null}),rpc:async()=>{calls++;if(abortDuring)controller.abort();return {data:{business_id:id,items:[{business_id:id,vehicle_id:id,version:0,media:null}]},error:null};}},async()=>actor);await assert.rejects(service.read(actor,id,[id],early.signal),{code:'REMOTE_ERROR'});assert.equal(calls,0);abortDuring=true;await assert.rejects(service.read(actor,id,[id],controller.signal),{code:'REMOTE_ERROR'});assert.equal(calls,1);const failing=new VehicleCovers({read:async()=>({data:[],error:null}),rpc:async()=>{throw Error('private transport details');}},async()=>actor);await assert.rejects(failing.write(scope,request),{code:'REMOTE_ERROR',message:'REMOTE_ERROR'});});
