import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BusinessSettingsService} from './business-settings';
import {defaultSettings,settingsError} from '../domain/business-settings';

const businessId='00000000-0000-4000-8000-000000000001';
const actorId='00000000-0000-4000-8000-000000000002';
const scope={businessId,actorId};
const request={business_id:businessId,operation_key:businessId,expected_version:0,fields:defaultSettings()};
const entry={business_id:businessId,name:'Negocio de prueba',timezone:'America/Mazatlan',currency:'MXN',version:1,fields:request.fields};
const receipt={ok:true,replayed:false,data:{changed:true,entry}};

for(const action of ['read','write'] as const){
 test(`settings ${action} rejects a late result after the actor changes`,async()=>{
  let actor:string|null=actorId;
  const service=new BusinessSettingsService({async read(){return {data:[],error:null};},async rpc(){actor=null;return {data:action==='read'?entry:receipt,error:null};}},async()=>actor);
  await assert.rejects(action==='read'?service.read(scope):service.write(scope,request),{code:action==='read'?'ACCESS_DENIED':'SESSION_CHANGED'});
 });
}

for(const rejected of [false,true])test(`settings write keeps a session change distinct after dispatch, rejected=${rejected}`,async()=>{
 let actor:string|null=actorId;
 const service=new BusinessSettingsService({async read(){return {data:[],error:null};},async rpc(){actor=null;return rejected?{data:null,error:{code:'P0001',message:'ACCESS_DENIED'}}:{data:receipt,error:null};}},async()=>actor);
 await assert.rejects(service.write(scope,request),(e:unknown)=>{assert.equal((e as {code:string}).code,'SESSION_CHANGED');assert.match(settingsError(e),/no se confirm/i);return true;});
});

test('settings canceled read does not invoke RPC',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const service=new BusinessSettingsService({async read(){return {data:[],error:null};},async rpc(){calls++;return {data:entry,error:null};}},async()=>actorId);
 await assert.rejects(service.read(scope,controller.signal),{code:'REMOTE_ERROR'});
 assert.equal(calls,0);
});

test('settings ignores a successful read canceled while RPC was pending',async()=>{
 const controller=new AbortController();
 const service=new BusinessSettingsService({async read(){return {data:[],error:null};},async rpc(){controller.abort();return {data:entry,error:null};}},async()=>actorId);
 await assert.rejects(service.read(scope,controller.signal),{code:'REMOTE_ERROR'});
});

for(const action of ['read','write'] as const){
 test(`settings ${action} normalizes transport failure and preserves request on retry`,async()=>{
  let calls=0;
  const service=new BusinessSettingsService({async read(){return {data:[],error:null};},async rpc(name,params){
   assert.equal(name,action==='read'?'read_business_settings':'write_business_settings');
   assert.deepEqual(params,action==='read'?{business_id:businessId}:request);
   if(++calls===1)throw new TypeError('Transport interrupted');
   return {data:action==='read'?entry:receipt,error:null};
  }},async()=>actorId);
  await assert.rejects(action==='read'?service.read(scope):service.write(scope,request),{code:'REMOTE_ERROR'});
  const result=await (action==='read'?service.read(scope):service.write(scope,request));
  assert.equal(result.version,1);assert.equal(calls,2);
 });
}
