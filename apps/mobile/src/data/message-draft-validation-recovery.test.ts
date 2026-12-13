import assert from 'node:assert/strict';
import test from 'node:test';
import {MessageDrafts,type MessageDraft} from './customer-message';
const scope={actorId:'00000000-0000-4000-8000-000000000011',businessId:'00000000-0000-4000-8000-000000000012',jobId:'00000000-0000-4000-8000-000000000013'};
const draft:MessageDraft={phone:'',text:'Mensaje de prueba',template:'received',includeSummary:false,lastAttempt:null};
test('invalid snapshot rejects as a promise and leaves previous stored capture intact',async()=>{
 const values=new Map<string,string>(),storage={getItem:async(k:string)=>values.get(k)??null,setItem:async(k:string,v:string)=>{values.set(k,v);},removeItem:async(k:string)=>{values.delete(k);}};
 const store=new MessageDrafts(storage);await store.write(scope,draft);let result:Promise<void>|undefined;
 assert.doesNotThrow(()=>{result=store.write(scope,{...draft,text:'a'.repeat(4001)});});await assert.rejects(result!,{code:'STORAGE_ERROR'});
 assert.deepEqual(await store.read(scope),draft);
});
test('a storage failure preserves prior capture and the same valid snapshot can be retried',async()=>{
 const values=new Map<string,string>();let fail=false;
 const storage={getItem:async(k:string)=>values.get(k)??null,setItem:async(k:string,v:string)=>{if(fail)throw Error('unavailable');values.set(k,v);},removeItem:async(k:string)=>{values.delete(k);}};
 const store=new MessageDrafts(storage);await store.write(scope,draft);const edited={...draft,text:'Texto actualizado'};fail=true;
 await assert.rejects(store.write(scope,edited),{code:'STORAGE_ERROR'});assert.deepEqual(await store.read(scope),draft);
 fail=false;await store.write(scope,edited);assert.deepEqual(await new MessageDrafts(storage).read(scope),edited);
});
