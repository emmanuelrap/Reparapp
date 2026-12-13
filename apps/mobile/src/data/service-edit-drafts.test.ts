import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ServiceEditDraftStore, type ServiceEditDraft } from './service-edit-drafts';
import { serviceEditRequest } from '../domain/service-edit';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
function setup(){const values=new Map<string,string>();const storage={async getItem(k:string){return values.get(k)??null;},async setItem(k:string,v:string){values.set(k,v);},async removeItem(k:string){values.delete(k);}};return {storage,store:new ServiceEditDraftStore(storage)};}
function draft():ServiceEditDraft {return {schema_version:1,itemId:id,expectedVersion:1,originalStatus:'requested',fields:{name:'Aceite',description:'',note:'',price:'',warrantyMonths:'',coverage:'',exclusions:''},pending:null};}
test('empty or malformed service edits cannot be overwritten or removed',async()=>{for(const corrupt of ['', '{}',JSON.stringify({...draft(),pending:{business_id:other}})]){const {store,storage}=setup(),key=`service-edit-v1:supabase:${id}:${id}:${id}`,d=draft();await storage.setItem(key,corrupt);for(const op of [()=>store.read(scope),()=>store.write(scope,d),()=>store.writeIfUnchanged(scope,null,d),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,d),()=>store.replaceIfUnchanged(scope,d,d),()=>store.clear(scope),()=>store.clear(scope,id)]){await assert.rejects(op(),{code:'STORAGE_ERROR'});assert.equal(await storage.getItem(key),corrupt);}}});
test('discard compares the service edit captured when invoked',async()=>{const {store}=setup(),d=draft();await store.write(scope,d);const removal=store.discardIfUnchanged(scope,d);d.fields.name='Modificado';assert.equal(await removal,true);});
test('edit drafts survive reconstruction and retain frozen request, scoped by actor/workshop/job',async()=>{
 const {store,storage}=setup();const d=draft();d.pending=serviceEditRequest(d.fields,{business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1,service_status:'performed'});
 await store.write(scope,d);d.fields.name='Later';const restored=await new ServiceEditDraftStore(storage).read(scope);assert.equal(restored?.fields.name,'Aceite');assert.equal(restored?.pending?.service_status,'performed');
 assert.equal(await store.read({...scope,actorId:other}),null);assert.equal(await store.read({...scope,jobId:other}),null);
});
test('late edit receipt cleanup cannot erase replacement intent, and malformed frozen scope fails closed',async()=>{
 const {store,storage}=setup();const d=draft();d.pending=serviceEditRequest(d.fields,{business_id:id,job_id:id,item_id:id,operation_key:other,expected_item_version:1,service_status:'performed'});
 await store.write(scope,d);assert.equal(await store.clear(scope),false);assert.deepEqual(await store.read(scope),d);await store.clear(scope,id);assert.ok(await store.read(scope));await store.clear(scope,other);assert.equal(await store.read(scope),null);
 const foreign={...d,pending:{...d.pending,job_id:other}};
 await assert.rejects(store.write(scope,foreign),{code:'STORAGE_ERROR'});
 await storage.setItem(`service-edit-v1:supabase:${id}:${id}:${id}`,JSON.stringify(foreign));await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});
});

test('compact service editor preserves unedited descriptive snapshot and optional note through restart',async()=>{
 const {store,storage}=setup();const d=draft();
 d.fields={...d.fields,description:'Incluye filtro',note:'Revisar fuga',coverage:'Labor',exclusions:'Mal uso',warrantyMonths:'3'};
 await store.write(scope,d);const restored=(await new ServiceEditDraftStore(storage).read(scope))!;
 const request=serviceEditRequest({...restored.fields,price:'250'},{business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1,service_status:'requested'});
 assert.equal(request.description,'Incluye filtro');assert.equal(request.note,'Revisar fuga');assert.equal(request.warranty_coverage,'Labor');assert.equal(request.warranty_months,3);
});

test('catalog link survives frozen retry and detach; legacy pending payload stays unchanged',async()=>{
 const {store,storage}=setup();const d=draft();const base={business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1,service_status:'requested' as const};
 d.fields.templateId=other;d.pending=serviceEditRequest(d.fields,base);await store.write(scope,d);
 const restored=(await new ServiceEditDraftStore(storage).read(scope))!;assert.deepEqual(restored.pending,d.pending);assert.equal(restored.fields.templateId,other);
 assert.ok(await store.releasePending(scope,id));d.fields.templateId='';d.pending=serviceEditRequest(d.fields,base);await store.write(scope,d);assert.equal((await store.read(scope))?.pending?.service_template_id,null);
 assert.ok(await store.releasePending(scope,id));delete d.fields.templateId;d.pending=serviceEditRequest(d.fields,base);await store.write(scope,d);assert.equal('service_template_id' in (await store.read(scope))!.pending!,false);
 assert.ok(await store.releasePending(scope,id));await assert.rejects(store.write(scope,{...d,pending:null,fields:{...d.fields,templateId:'invalid'}}),{code:'STORAGE_ERROR'});assert.equal((await store.read(scope))?.fields.templateId,undefined);
});
