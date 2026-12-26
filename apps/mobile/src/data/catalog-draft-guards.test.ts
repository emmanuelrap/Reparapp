import test from 'node:test';
import assert from 'node:assert/strict';
import { CatalogDraftStore } from './catalog-drafts';
import { SupplyDraftStore } from './supply-drafts';
import { catalogRequest, emptyCatalogFields } from '../domain/service-catalog';
import { supplyRequest, emptySupplyFields } from '../domain/supply-catalog';
import type {SupplyDraft} from './supply-drafts';

const id='00000000-0000-4000-8000-000000000001', otherId='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id};
for(const kind of ['store','material'] as const)test(`${kind}: invalid persisted capture survives every operation`,async()=>{const data=new Map<string,string>(),storage={async getItem(k:string){return data.get(k)??null;},async setItem(k:string,v:string){data.set(k,v);},async removeItem(k:string){data.delete(k);}},store=new SupplyDraftStore(storage),target={...scope,kind};const draft:SupplyDraft={schema_version:1,templateId:null,expectedVersion:null,fields:{...emptySupplyFields(),name:'Ficha'},pending:null};await store.write(target,draft);const key=[...data.keys()][0];for(const corrupt of ['', '{}',JSON.stringify({...draft,pending:{business_id:otherId}})]){data.set(key,corrupt);for(const op of [()=>store.read(target),()=>store.write(target,draft),()=>store.writeIfUnchanged(target,null,draft),()=>store.releasePending(target,id),()=>store.discardIfUnchanged(target,draft),()=>store.replaceIfUnchanged(target,draft,draft),()=>store.clear(target),()=>store.clear(target,id)]){await assert.rejects(op(),{code:'STORAGE_ERROR'});assert.equal(data.get(key),corrupt);}}});
for(const kind of ['store','material'] as const)test(`${kind}: discard freezes the expected capture`,async()=>{const data=new Map<string,string>(),store=new SupplyDraftStore({async getItem(k){return data.get(k)??null},async setItem(k,v){data.set(k,v)},async removeItem(k){data.delete(k)}}),target={...scope,kind};const draft:SupplyDraft={schema_version:1,templateId:null,expectedVersion:null,fields:{...emptySupplyFields(),name:'Ficha'},pending:null};await store.write(target,draft);const removal=store.discardIfUnchanged(target,draft);draft.fields.name='Cambio posterior';assert.equal(await removal,true);});
for(const kind of ['service','store','material'] as const) test(`${kind}: pending intent and stale decisions are protected`,async()=>{
 const data=new Map<string,string>();
 const storage={async getItem(k:string){return data.get(k)??null;},async setItem(k:string,v:string){data.set(k,v);},async removeItem(k:string){data.delete(k);}};
 const service=kind==='service';
 const fields=service?{...emptyCatalogFields(),name:'Servicio',price:'1'}:{...emptySupplyFields(),name:'Ficha',price:'1',cost:'1'};
 const target=service?scope:{...scope,kind};
 // Both stores expose the same operations; the fixture covers each concrete kind.
 const store:any=service?new CatalogDraftStore(storage):new SupplyDraftStore(storage);
 const second:any=service?new CatalogDraftStore(storage):new SupplyDraftStore(storage);
 const pending=service?catalogRequest(fields as any,scope,'create',null,null,id):supplyRequest(fields as any,scope,kind as 'store'|'material','create',null,null,id);
 const draft={schema_version:1,templateId:null,expectedVersion:null,fields,pending};
 await store.write(target,draft);
 const restored=await second.read(target);
 assert.equal(await store.clear(target),false);assert.deepEqual(await store.read(target),restored);
 await second.write(target,restored); // Retry after normalization remains possible.
 await assert.rejects(store.write(target,{...draft,pending:null}),{code:'OPERATION_PENDING'});
 assert.equal(await store.discardIfUnchanged(target,draft),false);
 assert.equal(await store.replaceIfUnchanged(target,draft,{...draft,pending:null}),false);
 assert.equal(await store.releasePending(target,otherId),null);
 const released=await store.releasePending(target,id);assert.equal(released.pending,null);
 const changed={...released,fields:{...released.fields,name:'Otro borrador'}};
 await second.write(target,changed);
 assert.equal(await store.discardIfUnchanged(target,released),false);
 assert.equal(await store.replaceIfUnchanged(target,released,{...released,fields}),false);
 assert.deepEqual(await store.read(target),changed);
 assert.equal(await store.replaceIfUnchanged(target,changed,released),true);
 assert.equal(await store.discardIfUnchanged(target,released),true);
 assert.equal(await store.read(target),null);
});
