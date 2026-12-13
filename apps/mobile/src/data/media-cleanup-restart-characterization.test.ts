import assert from 'node:assert/strict';import test from 'node:test';
import {MediaDraftStore,type MediaDraft} from './media-drafts';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
test('characterization: interruption after draft removal leaves no durable cleanup reference',async()=>{
 const values=new Map<string,string>(),files=new Set(['source','prepared']);const storage={async getItem(k:string){return values.get(k)??null},async setItem(k:string,v:string){values.set(k,v)},async removeItem(k:string){values.delete(k)}};
 const original={uri:'source',kind:'photo' as const,bytes:1,width:1,height:1,durationMs:null},draft:MediaDraft={schema_version:1,id,category:'progress',caption:'',quality:'1080',source:original,prepared:{...original,uri:'prepared',quality:'1080',mime:'image/jpeg',sha256:'a'.repeat(64)},pending:null};
 const store=new MediaDraftStore(storage);await store.write(scope,draft);assert.equal(await store.clear(scope,draft),true);
 // Simulate process termination before the subsequent filesystem cleanup.
 const restarted=new MediaDraftStore(storage);assert.equal(await restarted.read(scope),null);assert.deepEqual([...files].sort(),['prepared','source']);assert.equal(values.size,0);
});
