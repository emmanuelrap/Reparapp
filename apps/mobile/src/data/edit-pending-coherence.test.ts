import {strict as assert} from 'node:assert';import {test} from 'node:test';
import {ServiceEditDraftStore,type ServiceEditDraft} from './service-edit-drafts';
import {MaterialEditDraftStore,type MaterialEditDraft} from './material-edit-drafts';
import {serviceEditRequest,type ServiceEditFields} from '../domain/service-edit';
import {materialEditRequest,type MaterialEditFields} from '../domain/material-edit';
import {emptyItem} from '../domain/job-items';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},base={business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1};
test('pending service edit matches the visible fields and preserves performed intent',async()=>{
 const fields:ServiceEditFields={name:'Servicio',description:'Detalle',note:'Nota',price:'10.00',warrantyMonths:'12',coverage:'Cubre',exclusions:'Excluye'};
 const draft:ServiceEditDraft={schema_version:1,itemId:id,expectedVersion:1,originalStatus:'requested',fields,pending:serviceEditRequest(fields,{...base,service_status:'performed'})};
 let raw:string|null=null,mutations=0;const store=new ServiceEditDraftStore({async getItem(){return raw},async setItem(_k,v){mutations++;raw=v},async removeItem(){mutations++;raw=null}});
 await store.write(scope,draft);raw=JSON.stringify({...draft,fields:{...fields,price:'10'}});assert.equal((await store.read(scope))?.pending?.service_status,'performed');
 for(const patch of [{name:'Otro'},{price:'20'},{note:'Otra'},{coverage:'Otra'},{templateId:id}]){raw=JSON.stringify({...draft,fields:{...fields,...patch}});const before=raw,count=mutations;await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(store.write(scope,draft),{code:'STORAGE_ERROR'});assert.equal(raw,before);assert.equal(mutations,count);}
});
test('pending material edit matches the visible fields',async()=>{
 const {kind,templateId,saveTemplate,...initial}=emptyItem('material');const fields:MaterialEditFields={...initial,name:'Pieza',price:'10.00',cost:'5.00',quantity:'1',note:'Nota'};
 const draft:MaterialEditDraft={schema_version:1,itemId:id,expectedVersion:1,fields,pending:materialEditRequest(fields,base)};
 let raw:string|null=null,mutations=0;const store=new MaterialEditDraftStore({async getItem(){return raw},async setItem(_k,v){mutations++;raw=v},async removeItem(){mutations++;raw=null}});
 await store.write(scope,draft);raw=JSON.stringify({...draft,fields:{...fields,price:'10',cost:'5'}});assert.ok(await store.read(scope));
 for(const patch of [{name:'Otra'},{price:'20'},{cost:'8'},{quantity:'2'},{note:'Otra'},{materialStatus:'used'}]){raw=JSON.stringify({...draft,fields:{...fields,...patch}});const before=raw,count=mutations;await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(store.write(scope,draft),{code:'STORAGE_ERROR'});assert.equal(raw,before);assert.equal(mutations,count);}
});
