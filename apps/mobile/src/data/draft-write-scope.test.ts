import test from 'node:test';import assert from 'node:assert/strict';
import {JobItemDraftStore} from './job-item-drafts';
import {ServiceEditDraftStore,type ServiceEditDraft} from './service-edit-drafts';import {serviceEditRequest} from '../domain/service-edit';
import {MaterialEditDraftStore,type MaterialEditDraft} from './material-edit-drafts';import {materialEditRequest} from '../domain/material-edit';
import {emptyItem,itemRequest} from '../domain/job-items';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
function storage(){const map=new Map<string,string>();return {getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};}
test('foreign pending item cannot overwrite the current job capture',async()=>{
 const store=new JobItemDraftStore(storage()),fields={...emptyItem('service'),name:'Servicio'},original={schema_version:1 as const,fields,pending:null};await store.write(scope,original);
 for(const [businessId,jobId] of [[other,id],[id,other]]){
  await assert.rejects(store.write(scope,{...original,pending:itemRequest(fields,businessId,jobId,id)}),{code:'STORAGE_ERROR'});
  assert.deepEqual(await store.read(scope),original);
 }
});
test('foreign pending service edit cannot overwrite a valid capture',async()=>{
 const store=new ServiceEditDraftStore(storage()),original:ServiceEditDraft={schema_version:1,itemId:id,expectedVersion:1,originalStatus:'requested',fields:{name:'Servicio',description:'',note:'',price:'',warrantyMonths:'',coverage:'',exclusions:''},pending:null};
 await store.write(scope,original);const request=serviceEditRequest(original.fields,{business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1,service_status:'requested'});
 for(const change of [{business_id:other},{job_id:other},{item_id:other},{expected_item_version:2}]){
  await assert.rejects(store.write(scope,{...original,pending:{...request,...change}}),{code:'STORAGE_ERROR'});assert.deepEqual(await store.read(scope),original);
 }
});
test('foreign pending material edit cannot overwrite a valid capture',async()=>{
 const {kind,templateId,saveTemplate,...fields}={...emptyItem('material'),name:'Material'};
 const store=new MaterialEditDraftStore(storage()),original:MaterialEditDraft={schema_version:1,itemId:id,expectedVersion:1,fields,pending:null};
 await store.write(scope,original);const request=materialEditRequest(fields,{business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1});
 for(const change of [{business_id:other},{job_id:other},{item_id:other},{expected_item_version:2}]){
  await assert.rejects(store.write(scope,{...original,pending:{...request,...change}}),{code:'STORAGE_ERROR'});assert.deepEqual(await store.read(scope),original);
 }
});
