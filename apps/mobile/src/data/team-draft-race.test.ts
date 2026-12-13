import test from 'node:test';import assert from 'node:assert/strict';import {TeamDrafts} from './team-drafts';
test('team instances serialize a stale write before another pending intention',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id};
 let raw:string|null=null,block=false,release!:()=>void,observed!:()=>void;
 const entered=new Promise<void>(r=>observed=r),resume=new Promise<void>(r=>release=r);
 const storage={async getItem(){const v=raw;if(block){block=false;observed();await resume;}return v;},async setItem(_k:string,v:string){raw=v;},async removeItem(){raw=null;}};
 const a=new TeamDrafts(storage),b=new TeamDrafts(storage),empty={schema_version:1 as const,email:'',baseUrl:'',pending:null,link:null};
 block=true;const stale=a.write(scope,empty);await entered;
 let completed=false;const pending=b.write(scope,{...empty,pending:{business_id:id,operation_key:id,action:'deactivate',member_id:id,expected_version:1}}).then(()=>{completed=true});
 await new Promise(r=>setTimeout(r,30));assert.equal(completed,false);release();await stale;await pending;
 assert.equal((await a.read(scope)).pending?.operation_key,id);
 await assert.rejects(a.write(scope,empty),{code:'OPERATION_PENDING'});
 assert.equal((await b.read(scope)).pending?.operation_key,id);
});
test('empty team storage is corrupt and cannot be overwritten or released',async()=>{const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id},empty={schema_version:1 as const,email:'',baseUrl:'',pending:null,link:null};let raw:string|null='',writes=0;const store=new TeamDrafts({async getItem(){return raw},async setItem(_k,v){writes++;raw=v},async removeItem(){raw=null}});for(const operation of [()=>store.read(scope),()=>store.write(scope,empty),()=>store.writeIfUnchanged(scope,empty,empty),()=>store.release(scope,id),()=>store.confirm(scope,id,{} as never)]){await assert.rejects(operation(),{code:'STORAGE_ERROR'});assert.equal(raw,'');}assert.equal(writes,0);});
test('queued team write freezes its capture when called',async()=>{const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id};let raw:string|null=null;const store=new TeamDrafts({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),draft={schema_version:1 as const,email:'primero@example.test',baseUrl:'',pending:null,link:null};const writing=store.write(scope,draft);draft.email='despues@example.test';await writing;assert.equal((await store.read(scope)).email,'primero@example.test');});
