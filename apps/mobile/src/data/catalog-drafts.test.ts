import test from 'node:test';import assert from 'node:assert/strict';
import {CatalogDraftStore,type CatalogDraft} from './catalog-drafts';import {catalogRequest,emptyCatalogFields} from '../domain/service-catalog';
const id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id};
const storage=()=>{const data=new Map<string,string>();return {data,async getItem(k:string){return data.get(k)??null;},async setItem(k:string,v:string){data.set(k,v);},async removeItem(k:string){data.delete(k);}};};
const draft=():CatalogDraft=>({schema_version:1,templateId:null,expectedVersion:null,fields:{...emptyCatalogFields(),name:'X',price:'1.'},pending:null});
test('catalog draft restores partial fields and frozen intent, isolated by actor and business',async()=>{
 const s=storage(),store=new CatalogDraftStore(s);await store.write(scope,draft());assert.deepEqual(await new CatalogDraftStore(s).read(scope),draft());assert.equal(await store.read({...scope,actorId:id2}),null);assert.equal(await store.read({...scope,businessId:id2}),null);
 const d=draft();d.fields.price='1';d.pending=catalogRequest(d.fields,scope,'create',null,null,id);await store.write(scope,d);assert.deepEqual((await store.read(scope))?.pending,d.pending);
});
test('conditional cleanup preserves a later intent and corrupt data never becomes empty',async()=>{
 const s=storage(),store=new CatalogDraftStore(s),d=draft();d.fields.price='1';d.pending=catalogRequest(d.fields,scope,'create',null,null,id);await store.write(scope,d);await store.clear(scope,id2);assert.notEqual(await store.read(scope),null);
 const key=[...s.data.keys()][0];s.data.set(key,JSON.stringify({...d,pending:{...d.pending,business_id:id2}}));await assert.rejects(store.read(scope));s.data.set(key,'broken');await assert.rejects(store.read(scope));
});
test('storage failure prevents silently resetting or sending a catalog intention',async()=>{
 const store=new CatalogDraftStore({async getItem(){throw Error();},async setItem(){throw Error();},async removeItem(){throw Error();}});await assert.rejects(store.read(scope));await assert.rejects(store.write(scope,draft()));await assert.rejects(store.clear(scope));
});
test('empty and structurally corrupt catalog captures survive every mutation',async()=>{
 for(const corrupt of ['', '{}', JSON.stringify({...draft(),pending:{business_id:id2}})]){const s=storage(),store=new CatalogDraftStore(s),d=draft();await store.write(scope,d);const key=[...s.data.keys()][0];s.data.set(key,corrupt);for(const operation of [()=>store.read(scope),()=>store.write(scope,d),()=>store.writeIfUnchanged(scope,null,d),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,d),()=>store.replaceIfUnchanged(scope,d,d),()=>store.clear(scope),()=>store.clear(scope,id)]){await assert.rejects(operation(),{code:'STORAGE_ERROR'});assert.equal(s.data.get(key),corrupt);}}
});
test('conditional discard compares the invocation-time catalog snapshot',async()=>{const s=storage(),store=new CatalogDraftStore(s),d=draft();await store.write(scope,d);const clearing=store.discardIfUnchanged(scope,d);d.fields.name='Cambió después';assert.equal(await clearing,true);assert.equal(await store.read(scope),null);});
