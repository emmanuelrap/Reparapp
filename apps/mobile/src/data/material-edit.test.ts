import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SupabaseJobItems, type JobItemPort } from './supabase-job-items';
import { materialEditRequest, materialSnapshot, materialEditErrorMessage } from '../domain/material-edit';
import { emptyItem, ItemError } from '../domain/job-items';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
const {kind,templateId,saveTemplate,...fields}={...emptyItem('material'),name:'Radiador',price:'850',cost:'600',materialStatus:'used' as const};
const request=materialEditRequest(fields,{business_id:id,job_id:id,item_id:other,operation_key:id,expected_item_version:1});
const result={ok:true,replayed:false,data:{item_id:other,job_id:id,job_version:2,item_version:2,material_status:'used',changed:true,snapshot:materialSnapshot(request)}};
const service=(data:unknown,error:{code?:string;message?:string;details?:string|null}|null=null)=>new SupabaseJobItems({async actor(){return id;},async add(){throw Error();},async editMaterial(){return {data,error};}});
test('material editing explains account change and asks for result review',()=>{assert.match(materialEditErrorMessage(new ItemError('SESSION_CHANGED')),/cuenta anterior.*comprueba el resultado/i);});
test('material edit does not accept a response after the actor changes',async()=>{
 let actor:string|null=id;const writer=new SupabaseJobItems({async actor(){return actor;},async add(){throw Error();},async editMaterial(){actor=other;return {data:result,error:null};}});
 await assert.rejects(writer.editMaterial(scope,request),{code:'SESSION_CHANGED'});
});
test('material response must confirm scope, version, status and every editable field before cleanup',async()=>{
  assert.deepEqual(await service(result).editMaterial(scope,request),result.data);
  for(const change of [{item_id:id},{job_id:other},{item_version:1},{material_status:'pending'},{snapshot:undefined},{snapshot:{...result.data.snapshot,quantity_milli:2000}},{snapshot:{...result.data.snapshot,note:undefined}},{snapshot:{...result.data.snapshot,extra:true}}])await assert.rejects(service({...result,data:{...result.data,...change}}).editMaterial(scope,request),{code:'INVALID_DATA'});
});
test('lost reply retries exact frozen material intent; no-op and matching replay are accepted',async()=>{
  const seen:unknown[]=[];const port:JobItemPort={async actor(){return id;},async add(){throw Error();},async editMaterial(r){seen.push(r);if(seen.length===1)throw Error('network');return {data:{...result,replayed:true},error:null};}};
  const writer=new SupabaseJobItems(port);await assert.rejects(writer.editMaterial(scope,request),{code:'REMOTE_ERROR'});await writer.editMaterial(scope,request);assert.deepEqual(seen[0],seen[1]);
  await service({...result,data:{...result.data,changed:false,item_version:1}}).editMaterial(scope,request);
});
test('actor, cross-workshop, setup and controlled field errors stay distinct; raw provider detail is not surfaced',async()=>{
  await assert.rejects(service(null).editMaterial({...scope,businessId:other},request),{code:'ACCESS_DENIED'});
  const writer=new SupabaseJobItems({async actor(){return other;},async add(){throw Error();},async editMaterial(){throw Error('must not send');}});await assert.rejects(writer.editMaterial(scope,request),{code:'AUTH_REQUIRED'});
  await assert.rejects(service(null,{code:'PGRST202'}).editMaterial(scope,request),{code:'SETUP_REQUIRED'});
  await assert.rejects(service(null,{code:'P0001',message:'VERSION_CONFLICT'}).editMaterial(scope,request),{code:'VERSION_CONFLICT'});
  await assert.rejects(service(null,{code:'P0001',message:'VALIDATION_ERROR',details:'purchased_on'}).editMaterial(scope,request),{code:'VALIDATION_ERROR',field:'purchased_on'});
  await assert.rejects(service(null,{code:'P0001',message:'VALIDATION_ERROR',details:'private server detail'}).editMaterial(scope,request),{code:'VALIDATION_ERROR',field:undefined});
});
