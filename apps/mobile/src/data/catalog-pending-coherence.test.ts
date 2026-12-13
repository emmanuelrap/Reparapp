import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {CatalogDraftStore,type CatalogDraft} from './catalog-drafts';
import {catalogRequest,emptyCatalogFields} from '../domain/service-catalog';

test('pending service catalog details must match the frozen request',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id};
 const fields={...emptyCatalogFields(),name:'Servicio',price:'10.00',description:'Descripción',warrantyMonths:'12',coverage:'Cobertura',exclusions:'Exclusión'};
 const pending=catalogRequest(fields,scope,'create',null,null,id);
 const valid:CatalogDraft={schema_version:1,templateId:null,expectedVersion:null,fields,pending};
 let raw:string|null=null,mutations=0;const store=new CatalogDraftStore({async getItem(){return raw},async setItem(_k,v){mutations++;raw=v},async removeItem(){mutations++;raw=null}});
 await store.write(scope,valid);assert.ok(await store.read(scope));
 const equivalent={...valid,fields:{...fields,price:'10'}};raw=JSON.stringify(equivalent);assert.ok(await store.read(scope));
 for(const patch of [{name:'Otro'}, {price:'20'}, {description:'Otra'}, {warrantyMonths:'6'}, {coverage:'Otra'}, {exclusions:'Otra'}]){
  raw=JSON.stringify({...valid,fields:{...fields,...patch}});const before=mutations;
  await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
  await assert.rejects(store.write(scope,valid),{code:'STORAGE_ERROR'});
  assert.equal(mutations,before);
 }
});
