import assert from 'node:assert/strict';import test from 'node:test';
import {MediaDraftStore,MediaDraftSession,type MediaDraft} from './media-drafts';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,jobId:id};
const draft:MediaDraft={schema_version:1,id:other,category:'progress',caption:'',quality:'1080',source:{uri:'source',kind:'photo',bytes:1,width:1,height:1,durationMs:null},prepared:null,pending:null};
test('native cleanup excludes same-runtime draft writes until its comparison and synchronous cleanup finish',async()=>{
 let raw:string|null=null,entered!:()=>void,finish!:()=>void,hold=true;const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>finish=r),events:string[]=[];
 const storage={async getItem(){if(hold){hold=false;entered();await gate}return raw},async setItem(_k:string,v:string){events.push('write');raw=v},async removeItem(){raw=null}},first=new MediaDraftStore(storage),second=new MediaDraftStore(storage);
 const cleaning=first.runNativeCleanup(scope,id,()=>{events.push('cleanup')});await started;const writing=second.write(scope,draft);finish();await cleaning;await writing;assert.deepEqual(events,['cleanup','write']);
});
test('native cleanup refuses a matching or unreadable persisted draft',async()=>{
 for(const raw of [JSON.stringify(draft),'']){let called=false;const store=new MediaDraftStore({async getItem(){return raw},async setItem(){},async removeItem(){}});await assert.rejects(store.runNativeCleanup(scope,other,()=>{called=true}),{code:'STORAGE'});assert.equal(called,false);}
});
test('failed native file deletion does not poison the shared draft queue',async()=>{
 let raw:string|null=null;const store=new MediaDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
 await assert.rejects(store.runNativeCleanup(scope,id,()=>{throw Error('Simulated file failure')}),{code:'STORAGE'});
 await store.write(scope,draft);assert.deepEqual(await store.read(scope),draft);
});
test('a stale native editor cannot recreate its discarded capture after cleanup',async()=>{
 let raw:string|null=null,removed=false;const storage={async getItem(){return raw},async setItem(_k:string,v:string){raw=v},async removeItem(){raw=null}},one=new MediaDraftStore(storage),two=new MediaDraftStore(storage);
 await one.write(scope,draft);const editor=new MediaDraftSession(one),old=(await editor.initialize(scope))!;
 assert.equal(await two.clear(scope,draft),true);await two.runNativeCleanup(scope,other,()=>{removed=true});assert.equal(removed,true);
 await assert.rejects(editor.write(scope,{...old,caption:'Cambio tardío'}),{code:'CONFLICT'});assert.equal(await two.read(scope),null);
});
