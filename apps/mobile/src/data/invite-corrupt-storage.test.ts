import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AcceptanceDrafts,IncomingInvites,type AcceptanceDraft} from './incoming-invite';

const id='00000000-0000-4000-8000-000000000001';
const draft:AcceptanceDraft={schema_version:1,name:'Ficticio',username:'',pending:null,confirmed:null};

test('empty corrupt acceptance draft is not treated as absent or replaced',async()=>{
 let raw:string|null='',mutations=0;
 const store=new AcceptanceDrafts({async getItem(){return raw;},async setItem(_k,v){mutations++;raw=v;},async removeItem(){mutations++;raw=null;}});
 for(const operation of [()=>store.read(id),()=>store.write(id,draft),()=>store.release(id,id)]){
  await assert.rejects(operation,{code:'STORAGE_ERROR'});assert.equal(raw,'');
 }
 assert.equal(mutations,0);
});

test('empty corrupt incoming invitation is not cleared as if absent',async()=>{
 let raw:string|null='',mutations=0;
 const store=new IncomingInvites({async getItem(){return raw;},async setItem(_k,v){mutations++;raw=v;},async removeItem(){mutations++;raw=null;}});
 await assert.rejects(store.read(),{code:'STORAGE_ERROR'});await assert.rejects(store.clear(),{code:'STORAGE_ERROR'});
 assert.equal(raw,'');assert.equal(mutations,0);
});

test('clearing an absent incoming invitation does not remove a later independent capture',async()=>{
 const token='a'.repeat(64);let raw:string|null=null,mutations=0;
 const store=new IncomingInvites({async getItem(){const before=raw;raw=JSON.stringify({schema_version:1,token});return before;},async setItem(_k,v){mutations++;raw=v;},async removeItem(){mutations++;raw=null;}});
 assert.equal(await store.clear(),null);assert.equal(mutations,0);assert.equal(JSON.parse(raw!).token,token);
});
