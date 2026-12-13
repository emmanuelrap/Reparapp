import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BusinessSettingsService,SettingsDrafts} from './business-settings';
import {defaultSettings} from '../domain/business-settings';
const id='00000000-0000-4000-8000-000000000001',actor='00000000-0000-4000-8000-000000000002';
const scope={actorId:actor,businessId:id},request={business_id:id,operation_key:id,expected_version:0,fields:{...defaultSettings(),signature:'Taller'}};
const entry={business_id:id,name:'Taller',timezone:'America/Mazatlan',currency:'MXN',version:1,fields:request.fields};
test('settings adapter confirms scope, exact canonical fields and version before clearing any capture',async()=>{
 let value:unknown={ok:true,replayed:false,data:{changed:true,entry}};
 const service=new BusinessSettingsService({async read(){return{data:[],error:null};},async rpc(name,r){assert.equal(name,'write_business_settings');assert.deepEqual(r,request);return{data:value,error:null};}},async()=>actor);
 assert.equal((await service.write(scope,request)).version,1);
 for(const patch of [{business_id:actor},{version:0},{fields:{...request.fields,signature:'Other'}}]){value={ok:true,replayed:false,data:{changed:true,entry:{...entry,...patch}}};await assert.rejects(service.write(scope,request),{code:'INVALID_DATA'});}
 await assert.rejects(service.write({...scope,actorId:id},request),{code:'ACCESS_DENIED'});
});
test('settings read forwards cancellation and distinguishes installation, access and malformed responses',async()=>{
 let error:null|{code:string;message:string}=null;
 const signal=new AbortController().signal;
 const service=new BusinessSettingsService({async read(){return{data:[],error:null};},async rpc(name,r,s){assert.equal(name,'read_business_settings');assert.deepEqual(r,{business_id:id});assert.equal(s,signal);return{data:entry,error};}},async()=>actor);
 assert.equal((await service.read(scope,signal)).version,1);
 error={code:'42883',message:'unknown'};await assert.rejects(service.read(scope,signal),{code:'SETUP_REQUIRED'});error={code:'P0001',message:'ACCESS_DENIED'};await assert.rejects(service.read(scope,signal),{code:'ACCESS_DENIED'});
});
test('settings capture retains incomplete templates, isolates scope and refuses forged pending fields',async()=>{
 const map=new Map<string,string>();const storage={async getItem(k:string){return map.get(k)??null;},async setItem(k:string,v:string){map.set(k,v);},async removeItem(k:string){map.delete(k);}};const store=new SettingsDrafts(storage);
 const d={expectedVersion:0,fields:{...request.fields,template_received:'Hola {clien'},pending:null};await store.write(scope,d);assert.deepEqual(await new SettingsDrafts(storage).read(scope),d);
 assert.equal(await store.read({...scope,actorId:id}),null);assert.equal(await store.read({...scope,businessId:actor}),null);
 await store.write(scope,{expectedVersion:0,fields:request.fields,pending:request});assert.deepEqual((await store.read(scope))?.pending,request);
 const newer={...request,operation_key:actor};await assert.rejects(store.write(scope,{expectedVersion:0,fields:request.fields,pending:newer}),{code:'OPERATION_PENDING'});await store.releasePending(scope,request.operation_key);await store.write(scope,{expectedVersion:0,fields:request.fields,pending:newer});assert.equal(await store.clear(scope,request.operation_key),false);assert.equal((await store.read(scope))?.pending?.operation_key,actor);
 const forged={expectedVersion:0,fields:{...request.fields,signature:'Forged'},pending:request};
 await assert.rejects(store.write(scope,forged),{code:'STORAGE_ERROR'});
 assert.equal((await store.read(scope))?.pending?.operation_key,actor);
 // Simulate pre-existing corrupt storage separately from the protected write path.
 map.set(Array.from(map.keys())[0],JSON.stringify(forged));await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
 await assert.rejects(store.clear(scope),{code:'STORAGE_ERROR'});assert.equal(map.size,1);
});
