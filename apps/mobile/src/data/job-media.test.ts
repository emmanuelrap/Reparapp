import test from 'node:test';
import assert from 'node:assert/strict';
import { JobMediaService, type MediaPort } from './job-media';
import { MediaDraftStore, type MediaDraft } from './media-drafts';
import { MediaError, mediaReservation, type MediaEntry, type PreparedMedia } from '../domain/job-media';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'},id='00000000-0000-4000-8000-000000000004';
const file:PreparedMedia={uri:'local',kind:'video',bytes:3,width:1920,height:1080,durationMs:1000,mime:'video/mp4',quality:'1080',sha256:'a'.repeat(64)},r=mediaReservation(scope,id,file,'progress','');
function fixture(){let entry:MediaEntry|null=null,uploaded=false,count=0;const port:MediaPort={async actor(){return scope.actorId;},async access(){return true;},async list(){return entry?[entry]:[];},async find(){return entry;},async reserve(request){entry={...request,state:'pending',created_at:'2026-10-06T12:00:00Z'};count++;},async upload(){uploaded=true;},async complete(){if(!uploaded)throw new MediaError('REMOTE');entry={...entry!,state:'ready'};return entry;},async signedUrl(){return 'https://example.invalid/private';}};return {port,get entry(){return entry;},get count(){return count;}};}
test('media access rechecks the actor after asynchronous access lookup',async()=>{const f=fixture();let current:string|null=scope.actorId,calls=0;f.port.actor=async()=>current;f.port.access=async()=>{current=null;return true;};f.port.list=async()=>{calls++;return [];};await assert.rejects(new JobMediaService(f.port).list(scope,new AbortController().signal),{code:'ACCESS'});assert.equal(calls,0);});
test('media save stops before reservation or upload if actor changes during a preceding step',async()=>{
 for(const step of ['find','reserve'] as const){const f=fixture();let actor:string|null=scope.actorId,reserves=0,uploads=0;const find=f.port.find,reserve=f.port.reserve;f.port.actor=async()=>actor;
  f.port.find=async(...args)=>{const value=await find(...args);if(step==='find')actor=null;return value;};
  f.port.reserve=async(...args)=>{reserves++;await reserve(...args);if(step==='reserve')actor=null;};f.port.upload=async()=>{uploads++;};
  await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'ACCESS'});assert.equal(uploads,0);if(step==='find')assert.equal(reserves,0);
 }
});
test('media save does not finalize after the actor changes during upload',async()=>{
 for(const reject of [false,true]){const f=fixture();let actor:string|null=scope.actorId,completions=0;f.port.actor=async()=>actor;f.port.upload=async()=>{actor=null;if(reject)throw new MediaError('REMOTE');};f.port.complete=async()=>{completions++;throw Error('must not finalize');};
  await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'ACCESS'});assert.equal(completions,0);assert.equal(f.count,1);
 }
});
test('media save does not reconcile a reservation under a different actor',async()=>{
 for(const reject of [false,true]){const f=fixture(),find=f.port.find;let actor:string|null=scope.actorId,finds=0;f.port.actor=async()=>actor;f.port.find=async(...args)=>{finds++;return find(...args);};f.port.reserve=async()=>{actor=null;if(reject)throw new MediaError('REMOTE');};
  await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'ACCESS'});assert.equal(finds,1);
 }
});
test('a reservation left by an account change is recovered with the same media identity',async()=>{
 const f=fixture(),reserve=f.port.reserve;let actor:string|null=scope.actorId,uploads=0;f.port.actor=async()=>actor;
 f.port.reserve=async request=>{await reserve(request);actor=null;};const upload=f.port.upload;f.port.upload=async(...args)=>{uploads++;await upload(...args);};
 const service=new JobMediaService(f.port);await assert.rejects(service.save(scope,r,new ArrayBuffer(3)),{code:'ACCESS'});assert.equal(f.entry?.state,'pending');assert.equal(f.count,1);assert.equal(uploads,0);
 actor=scope.actorId;const result=await service.save(scope,r,new ArrayBuffer(3));assert.equal(result.state,'ready');assert.equal(result.id,r.id);assert.equal(f.count,1);assert.equal(uploads,1);
});
test('media lookup does not start signing or downloading after the actor changes',async()=>{
 for(const action of ['url','download'] as const){const f=fixture(),service=new JobMediaService(f.port),entry=await service.save(scope,r,new ArrayBuffer(3));let actor:string|null=scope.actorId,calls=0;const find=f.port.find;f.port.actor=async()=>actor;f.port.find=async(...args)=>{const value=await find(...args);actor=null;return value;};f.port.signedUrl=async()=>{calls++;return 'https://example.invalid/private';};f.port.download=async()=>{calls++;return {bytes:new ArrayBuffer(3),mime:r.mime,sha256:r.content_hash};};
  await assert.rejects(action==='url'?service.url(scope,entry):service.download(scope,entry),{code:'ACCESS'});assert.equal(calls,0);
 }
});
test('empty or falsy-invalid media drafts cannot be overwritten or cleared',async()=>{const draft:MediaDraft={schema_version:1,id,source:file,prepared:file,pending:null,caption:'',category:'progress',quality:'1080'};for(const atomic of [false,true])for(const broken of ['',JSON.stringify({...draft,pending:false}),JSON.stringify({...draft,prepared:false})]){let value:string|null=broken;const storage={async getItem(){return value},async setItem(_k:string,v:string){value=v},async removeItem(){value=null},...(atomic?{async atomicUpdate(_k:string,fn:(raw:string|null)=>{value:string|null;result:boolean}){const result=fn(value);if(result.result)value=result.value;return result.result;}}:{})},store=new MediaDraftStore(storage);for(const action of [()=>store.read(scope),()=>store.write(scope,draft),()=>store.writeIfUnchanged(scope,null,draft),()=>store.clear(scope,draft)]){await assert.rejects(action(),{code:'STORAGE'});assert.equal(value,broken);}}});
test('media discard compares the capture frozen at invocation',async()=>{let value:string|null=null;const store=new MediaDraftStore({async getItem(){return value},async setItem(_k,v){value=v},async removeItem(){value=null}}),draft:MediaDraft={schema_version:1,id,source:file,prepared:file,pending:null,caption:'Antes',category:'progress',quality:'1080'};await store.write(scope,draft);const clearing=store.clear(scope,draft);draft.caption='Después';assert.equal(await clearing,true);assert.equal(await store.read(scope),null);});
test('malformed lookup values cannot create or upload a reservation',async()=>{for(const invalid of [false,0,'',undefined]){const f=fixture();let reserves=0,uploads=0;f.port.find=async()=>invalid;f.port.reserve=async()=>{reserves++;};f.port.upload=async()=>{uploads++;};await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'REMOTE'});assert.equal(reserves,0);assert.equal(uploads,0);}});
test('a malformed lookup after failed reservation cannot trigger upload',async()=>{const f=fixture();let reads=0,uploads=0;f.port.find=async()=>++reads===1?null:false;f.port.reserve=async()=>{throw new MediaError('REMOTE');};f.port.upload=async()=>{uploads++;};await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'REMOTE'});assert.equal(reads,2);assert.equal(uploads,0);});
test('session change during finalization does not confirm save to the former actor',async()=>{
 const f=fixture(),complete=f.port.complete;f.port.complete=async(...args)=>{const result=await complete(...args);f.port.actor=async()=>null;return result;};
 await assert.rejects(new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3)),{code:'ACCESS'});
 assert.equal(f.entry?.state,'ready');assert.equal(f.count,1);
 f.port.actor=async()=>scope.actorId;assert.equal((await new JobMediaService(f.port).save(scope,r,new ArrayBuffer(3))).state,'ready');assert.equal(f.count,1);
});
test('revocation while signing or listing does not expose a successful result',async()=>{
 const f=fixture(),service=new JobMediaService(f.port),entry=await service.save(scope,r,new ArrayBuffer(3));
 f.port.signedUrl=async()=>{f.port.access=async()=>false;return 'https://example.invalid/private';};
 await assert.rejects(service.url(scope,entry),{code:'ACCESS'});
 f.port.access=async()=>true;f.port.list=async()=>{f.port.actor=async()=>null;return [entry];};
 await assert.rejects(service.list(scope,new AbortController().signal),{code:'ACCESS'});
});
test('aborted list does not dispatch and ignores response from an abort-insensitive transport',async()=>{
 const f=fixture(),service=new JobMediaService(f.port);let calls=0;const abort=new AbortController();abort.abort();f.port.list=async()=>{calls++;return [];};
 await assert.rejects(service.list(scope,abort.signal),{code:'REMOTE'});assert.equal(calls,0);
 const late=new AbortController();f.port.list=async()=>{calls++;late.abort();return [];};await assert.rejects(service.list(scope,late.signal),{code:'REMOTE'});assert.equal(calls,1);
});
test('attachment upload and confirmed retry use one immutable ID and do not re-upload',async()=>{const f=fixture(),service=new JobMediaService(f.port),bytes=new ArrayBuffer(3);const e=await service.save(scope,r,bytes);assert.equal(e.state,'ready');f.port.upload=async()=>{throw Error('should not run');};assert.deepEqual(await service.save(scope,r,bytes),e);assert.equal(f.count,1);});
test('lost reservation/upload/finalization responses recover, without declaring an absent object ready',async()=>{
 const f=fixture(),reserve=f.port.reserve,upload=f.port.upload;
 f.port.reserve=async request=>{await reserve(request);throw new MediaError('REMOTE');};f.port.upload=async(...args)=>{await upload(...args);throw new MediaError('REMOTE');};
 const service=new JobMediaService(f.port);assert.equal((await service.save(scope,r,new ArrayBuffer(3))).state,'ready');assert.equal(f.count,1);
 const g=fixture();g.port.upload=async()=>{throw new MediaError('REMOTE');};await assert.rejects(new JobMediaService(g.port).save(scope,r,new ArrayBuffer(3)));assert.equal(g.entry?.state,'pending');
 const h=fixture(),hComplete=h.port.complete;h.port.complete=async(...args)=>{await hComplete(...args);throw new MediaError('REMOTE');};
 const hService=new JobMediaService(h.port);await assert.rejects(hService.save(scope,r,new ArrayBuffer(3)));assert.equal((await hService.save(scope,r,new ArrayBuffer(3))).state,'ready');assert.equal(h.count,1);
});
test('scope/actor/payload mismatch, revoked access and invalid remote effects reject',async()=>{
 const f=fixture(),service=new JobMediaService(f.port);await service.save(scope,r,new ArrayBuffer(3));
 await assert.rejects(service.save(scope,{...r,caption:'changed'},new ArrayBuffer(3)),/CONFLICT/);await assert.rejects(service.save(scope,r,new ArrayBuffer(2)),/VALIDATION/);
 f.port.access=async()=>false;await assert.rejects(service.list(scope,new AbortController().signal),/ACCESS/);f.port.access=async()=>true;f.port.actor=async()=>null;await assert.rejects(service.save(scope,r,new ArrayBuffer(3)),/ACCESS/);
 const g=fixture();g.port.complete=async()=>({...r,state:'ready',created_at:'2026-10-06T12:00:00Z',business_id:scope.actorId});await assert.rejects(new JobMediaService(g.port).save(scope,r,new ArrayBuffer(3)));
});
test('media drafts preserve frozen intent and remain isolated, conditional clear protects a newer capture',async()=>{
 const values=new Map<string,string>(),store=new MediaDraftStore({async getItem(k){return values.get(k)??null;},async setItem(k,v){values.set(k,v);},async removeItem(k){values.delete(k);}});
 const draft:MediaDraft={schema_version:1,id,source:file,prepared:file,pending:r,caption:'',category:'progress',quality:'1080'};
 await store.write(scope,draft);assert.deepEqual(await store.read(scope),draft);assert.equal(await store.read({...scope,actorId:scope.businessId}),null);
 assert.equal(await store.clear(scope,{...draft,id:scope.jobId}),false);assert.deepEqual(await store.read(scope),draft);await assert.rejects(store.write(scope,{...draft,pending:null}),{code:'CONFLICT'});assert.equal(await store.clear(scope,draft),true);assert.equal(await store.read(scope),null);
 await assert.rejects(store.write(scope,{...draft,caption:'changed'}));
 const broken=new MediaDraftStore({async getItem(){return '{';},async setItem(){throw Error();},async removeItem(){throw Error();}});await assert.rejects(broken.read(scope));await assert.rejects(broken.write(scope,draft));
});

test('stale media discard cannot remove the same capture after reservation',async()=>{
 const values=new Map<string,string>(),storage={async getItem(k:string){return values.get(k)??null},async setItem(k:string,v:string){values.set(k,v)},async removeItem(k:string){values.delete(k)}},one=new MediaDraftStore(storage),two=new MediaDraftStore(storage);
 const draft:MediaDraft={schema_version:1,id,source:file,prepared:file,pending:null,caption:'',category:'progress',quality:'1080'},frozen={...draft,pending:r};
 await one.write(scope,draft);await two.write(scope,frozen);assert.equal(await one.clear(scope,draft),false);await assert.rejects(one.write(scope,draft),{code:'CONFLICT'});assert.deepEqual(await two.read(scope),frozen);assert.equal(await two.clear(scope,frozen),true);
});
