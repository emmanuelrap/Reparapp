import {strict as assert} from 'node:assert';import {test} from 'node:test';
import {SupplyDraftStore,type SupplyDraft} from './supply-drafts';
import {supplyRequest,emptySupplyFields,type SupplyKind} from '../domain/supply-catalog';

for(const kind of ['store','material'] as const)test(`${kind}: pending catalog details match the frozen request`,async()=>{
 const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,kind};
 const fields={...emptySupplyFields(),name:'Ficha',description:'Descripción',price:'10.00',cost:'5.00',storeId:other,phone:'123',address:'Domicilio',warrantyMonths:'12',coverage:'Cobertura',exclusions:'Exclusión'};
 const pending=supplyRequest(fields,scope,kind,'create',null,null,id);
 const valid:SupplyDraft={schema_version:1,templateId:null,expectedVersion:null,fields,pending};
 let raw:string|null=null,writes=0;const store=new SupplyDraftStore({async getItem(){return raw},async setItem(_k,v){writes++;raw=v},async removeItem(){writes++;raw=null}});
 await store.write(scope,valid);assert.ok(await store.read(scope));raw=JSON.stringify({...valid,fields:{...fields,price:'10',cost:'5'}});assert.ok(await store.read(scope));
 const patches:Partial<typeof fields>[] = kind==='store'?[{name:'Otro'},{description:'Otra'},{phone:'456'},{address:'Otro'}]:[{name:'Otro'},{price:'20'},{cost:'8'},{unit:'litro'},{storeId:id},{warrantyMonths:'6'},{coverage:'Otra'},{exclusions:'Otra'}];
 for(const patch of patches){const bad=JSON.stringify({...valid,fields:{...fields,...patch}});raw=bad;const before=writes;await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(store.write(scope,valid),{code:'STORAGE_ERROR'});assert.equal(raw,bad);assert.equal(writes,before);}
});
