import test from 'node:test';import assert from 'node:assert/strict';import {CatalogDraftSession} from './catalog-draft-session';import {CatalogDraftStore} from './catalog-drafts';import {SupplyDraftStore} from './supply-drafts';import {emptyCatalogFields} from '../domain/service-catalog';import {emptySupplyFields} from '../domain/supply-catalog';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id};
for(const kind of ['service','store','material'] as const)test(`${kind}: stale catalog capture never replaces newer data`,async()=>{
 let raw:string|null=null;const storage={async getItem(){return raw},async setItem(_k:string,v:string){raw=v},async removeItem(){raw=null}},target=kind==='service'?scope:{...scope,kind};
 const store:any=kind==='service'?new CatalogDraftStore(storage):new SupplyDraftStore(storage),fields=kind==='service'?emptyCatalogFields():emptySupplyFields(),initial={schema_version:1,templateId:null,expectedVersion:null,fields:{...fields,name:'Inicial'},pending:null};await store.write(target,initial);
 const a=new CatalogDraftSession<any,any>(store),b=new CatalogDraftSession<any,any>(store),left=await a.initialize(target),right=await b.initialize(target),newer={...left,fields:{...left.fields,name:'Más reciente'}};
 await a.write(target,newer);await assert.rejects(b.write(target,{...right,fields:{...right.fields,description:'Anterior'}}),{code:'OPERATION_PENDING'});assert.deepEqual(await store.read(target),newer);
});
test('catalog session recovers an intention persisted before storage failure',async()=>{
 let raw:string|null=null,fail=true;const storage={async getItem(){return raw},async setItem(_k:string,v:string){raw=v;if(fail){fail=false;throw Error('persisted then failed')}},async removeItem(){raw=null}},store=new CatalogDraftStore(storage),session=new CatalogDraftSession(store),draft={schema_version:1 as const,templateId:null,expectedVersion:null,fields:emptyCatalogFields(),pending:null};
 assert.equal(await session.initialize(scope),null);await assert.rejects(session.write(scope,draft),{code:'STORAGE_ERROR'});await session.write(scope,draft);assert.deepEqual(await store.read(scope),draft);
});
