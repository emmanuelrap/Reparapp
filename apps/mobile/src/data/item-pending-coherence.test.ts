import {strict as assert} from 'node:assert';import {test} from 'node:test';
import {JobItemDraftStore,type ItemDraft} from './job-item-drafts';
import {emptyItem,itemRequest,type ItemKind} from '../domain/job-items';

for(const kind of ['service','material'] as ItemKind[])test(`${kind}: pending job item matches the fields shown`,async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
 const fields={...emptyItem(kind),name:'Servicio ficticio',price:'10.00',quantity:'1',note:'Nota',description:'Descripción'};
 const pending=itemRequest(fields,id,id,id);const draft:ItemDraft={schema_version:1,fields,pending};let raw:string|null=null,mutations=0;
 const store=new JobItemDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v;mutations++},async removeItem(){raw=null;mutations++}});
 await store.write(scope,draft);raw=JSON.stringify({...draft,fields:{...fields,price:'10'}});assert.ok(await store.read(scope));
 for(const patch of [{name:'Otro'},{price:'20'},{note:'Otra'},{description:'Otra'},...(kind==='material'?[{quantity:'2'},{unit:'litro'},{cost:'5'}]:[])]){
  raw=JSON.stringify({...draft,fields:{...fields,...patch}});const before=raw,count=mutations;await assert.rejects(store.read(scope),{code:'STORAGE_ERROR'});await assert.rejects(store.write(scope,draft),{code:'STORAGE_ERROR'});assert.equal(raw,before);assert.equal(mutations,count);
 }
});
