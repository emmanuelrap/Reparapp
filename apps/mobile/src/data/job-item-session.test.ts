import test from 'node:test';import assert from 'node:assert/strict';
import {JobItemDraftStore,type ItemDraft} from './job-item-drafts';import {DraftEditSession} from './draft-edit-session';import {emptyItem} from '../domain/job-items';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
test('characterization: unconditioned item draft writes can overwrite a newer ordinary capture',async()=>{
 let raw:string|null=null;const store=new JobItemDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),draft:ItemDraft={schema_version:1,fields:{...emptyItem('service'),name:'Original'},pending:null};await store.write(scope,draft);const a=(await store.read(scope))!,b=(await store.read(scope))!;await store.write(scope,{...a,fields:{...a.fields,name:'Reciente'}});await store.write(scope,{...b,fields:{...b.fields,note:'Anterior'}});assert.equal((await store.read(scope))?.fields.name,'Original');
});
for(const kind of ['service','material'] as const)test(`${kind}: stale editor cannot overwrite a newer unsent item capture`,async()=>{
 let raw:string|null=null;const store=new JobItemDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),draft:ItemDraft={schema_version:1,fields:{...emptyItem(kind),name:'Original'},pending:null};await store.write(scope,draft);
 const a=new DraftEditSession(store),b=new DraftEditSession(store),first=(await a.initialize(scope))!,second=(await b.initialize(scope))!,latest={...first,fields:{...first.fields,name:'Reciente'}};
 await a.write(scope,latest);await assert.rejects(b.write(scope,{...second,fields:{...second.fields,note:'Anterior'}}),{code:'OPERATION_PENDING'});assert.deepEqual(await store.read(scope),latest);
});
test('item session reconciles a local write that committed before returning an error',async()=>{
 let raw:string|null=null,fail=true;const store=new JobItemDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v;if(fail){fail=false;throw Error('acknowledgement lost')}},async removeItem(){raw=null}}),session=new DraftEditSession(store),draft:ItemDraft={schema_version:1,fields:{...emptyItem('service'),name:'Servicio'},pending:null};
 assert.equal(await session.initialize(scope),null);await assert.rejects(session.write(scope,draft),{code:'STORAGE_ERROR'});await session.write(scope,draft);assert.deepEqual(await store.read(scope),draft);
});
