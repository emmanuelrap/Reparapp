import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MaterialEditDraftStore, type MaterialEditDraft } from './material-edit-drafts';
import { emptyItem } from '../domain/job-items';
import { materialEditRequest } from '../domain/material-edit';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
const {kind,templateId,saveTemplate,...fields}={...emptyItem('material'),name:'Aceite',description:'Descripción',note:'Guardar envase',store:'Refacciones',price:''};
const draft=():MaterialEditDraft=>({schema_version:1,itemId:id,expectedVersion:1,fields:{...fields},pending:null});
function setup(){const map=new Map<string,string>();const storage={async getItem(k:string){return map.get(k)??null;},async setItem(k:string,v:string){map.set(k,v);},async removeItem(k:string){map.delete(k);}};return {storage,store:new MaterialEditDraftStore(storage)};}
test('empty or malformed material edits cannot be overwritten or removed',async()=>{for(const corrupt of ['', '{}',JSON.stringify({...draft(),pending:{business_id:other}})]){const {store,storage}=setup(),key=`material-edit-v1:supabase:${id}:${id}:${id}`,d=draft();await storage.setItem(key,corrupt);for(const op of [()=>store.read(scope),()=>store.write(scope,d),()=>store.writeIfUnchanged(scope,null,d),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,d),()=>store.replaceIfUnchanged(scope,d,d),()=>store.clear(scope),()=>store.clear(scope,id)]){await assert.rejects(op(),{code:'STORAGE_ERROR'});assert.equal(await storage.getItem(key),corrupt);}}});
test('discard compares the material edit captured when invoked',async()=>{const {store}=setup(),d=draft();await store.write(scope,d);const removal=store.discardIfUnchanged(scope,d);d.fields.name='Modificado';assert.equal(await removal,true);});
test('partial material capture and exact frozen request survive restart, isolated by actor/business/job',async()=>{
  const {storage,store}=setup();const d=draft();await store.write(scope,d);assert.equal((await new MaterialEditDraftStore(storage).read(scope))?.fields.note,'Guardar envase');
  d.pending=materialEditRequest(d.fields,{business_id:id,job_id:id,item_id:id,operation_key:other,expected_item_version:1});await store.write(scope,d);d.fields.note='Later';
  const restored=await new MaterialEditDraftStore(storage).read(scope);assert.equal(restored?.pending?.note,'Guardar envase');assert.equal(restored?.fields.note,'Guardar envase');
  for(const key of ['actorId','businessId','jobId'])assert.equal(await store.read({...scope,[key]:other}),null);
});
test('late cleanup cannot erase another intention; corrupt scope and baseline fail closed',async()=>{
  const {store,storage}=setup();const d=draft();d.pending=materialEditRequest(d.fields,{business_id:id,job_id:id,item_id:id,operation_key:other,expected_item_version:1});
  await store.write(scope,d);assert.equal(await store.clear(scope),false);assert.deepEqual(await store.read(scope),d);await store.clear(scope,id);assert.ok(await store.read(scope));await store.clear(scope,other);assert.equal(await store.read(scope),null);
  for(const bad of [{...d,pending:{...d.pending,job_id:other}},{...d,expectedVersion:0},{...d,fields:{...fields,materialStatus:'invalid' as never}}]){await storage.setItem(`material-edit-v1:supabase:${id}:${id}:${id}`,JSON.stringify(bad));await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});}
});
test('storage failure is explicit and cannot be mistaken for an empty successful draft',async()=>{
  const store=new MaterialEditDraftStore({async getItem(){throw Error();},async setItem(){throw Error();},async removeItem(){throw Error();}});
  await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(store.write(scope,draft()),{code:'STORAGE_ERROR'});await assert.rejects(store.clear(scope),{code:'STORAGE_ERROR'});
});
