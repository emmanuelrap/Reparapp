import assert from 'node:assert/strict';
import {test} from 'node:test';
import {RecordDrafts} from './record-drafts';

const id='00000000-0000-4000-8000-000000000001';
const draft={version:1 as const,expectedVersion:1,fields:{name:'Cliente',phone:'',address:'',description:'Equipo',brand:'',model:'',plate:'',internal_note:''},pending:null};
for(const kind of ['customer','vehicle'] as const)test(`${kind}: invalid stored drafts are not replaced or deleted`,async()=>{
 let raw:string|null='',mutations=0;
 const store=new RecordDrafts({async getItem(){return raw;},async setItem(_k,value){mutations++;raw=value;},async removeItem(){mutations++;raw=null;}});
 const scope={actorId:id,businessId:id,recordId:id,kind};
 const operations=[()=>store.read(scope),()=>store.write(scope,draft),()=>store.writeIfUnchanged(scope,null,draft),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,draft),()=>store.clear(scope),()=>store.clear(scope,id)];
 for(const corrupted of ['', '{}', 'null', JSON.stringify({...draft,fields:{...draft.fields,name:123}})]){
  raw=corrupted;
  for(const operation of operations){await assert.rejects(operation,{code:'STORAGE_ERROR'});assert.equal(raw,corrupted);}
 }
 assert.equal(mutations,0);
});

test('an invalid new capture does not replace an existing record draft',async()=>{
 let raw:string|null=JSON.stringify(draft),mutations=0;
 const store=new RecordDrafts({async getItem(){return raw;},async setItem(_k,value){mutations++;raw=value;},async removeItem(){mutations++;raw=null;}});
 const scope={actorId:id,businessId:id,recordId:id,kind:'customer' as const},bad={...draft,expectedVersion:0};
 await assert.rejects(store.write(scope,bad),{code:'STORAGE_ERROR'});
 await assert.rejects(store.writeIfUnchanged(scope,draft,bad),{code:'STORAGE_ERROR'});
 assert.equal(mutations,0);assert.deepEqual(JSON.parse(raw!),draft);
});
