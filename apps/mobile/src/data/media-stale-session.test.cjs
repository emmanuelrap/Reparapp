const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MediaDraftStore,MediaDraftSession,MediaDraftConflict}=require('./media-drafts.ts');
const {MediaError}=require('../domain/job-media.ts');
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const scope={actorId:id,businessId:id,jobId:id};
const source={uri:'fake:photo',kind:'photo',bytes:100,width:100,height:100,durationMs:null};
const draft={schema_version:1,id,category:'progress',caption:'',quality:'1080',source,prepared:null,pending:null};
function setup(){let raw=null,fail=false;const storage={async getItem(){return raw},async setItem(_k,v){raw=v;if(fail){fail=false;throw Error('late failure')}},async removeItem(){raw=null}};const store=new MediaDraftStore(storage);return {store,failNext(){fail=true}}}
const conflict=e=>e.code==='CONFLICT';
test('a stale edit cannot overwrite a newer caption',async()=>{const {store}=setup();await store.write(scope,draft);const a=new MediaDraftSession(store),b=new MediaDraftSession(store),x=await a.initialize(scope),y=await b.initialize(scope);await a.write(scope,{...x,caption:'Descripción reciente'});await assert.rejects(b.write(scope,{...y,category:'reception'}),conflict);assert.equal((await store.read(scope)).caption,'Descripción reciente');assert.equal((await b.initialize(scope)).caption,'Descripción reciente')});
test('a persisted write that throws can be safely rebased',async()=>{const f=setup(),s=new MediaDraftSession(f.store);await s.initialize(scope);f.failNext();await assert.rejects(s.write(scope,draft));await s.write(scope,{...draft,caption:'Segunda edición'});assert.equal((await f.store.read(scope)).caption,'Segunda edición')});
test('concurrent first captures do not overwrite each other',async()=>{const {store}=setup(),a=new MediaDraftSession(store),b=new MediaDraftSession(store);await a.initialize(scope);await b.initialize(scope);await a.write(scope,draft);await assert.rejects(b.write(scope,{...draft,id:other}),conflict);assert.equal((await store.read(scope)).id,id)});
test('scope changes and stale deletion cannot mutate another capture',async()=>{const {store}=setup();await store.write(scope,draft);const a=new MediaDraftSession(store),b=new MediaDraftSession(store),x=await a.initialize(scope),y=await b.initialize(scope);await a.write(scope,{...x,caption:'Conservada'});assert.equal(await b.clear(scope,y),false);await assert.rejects(b.write({...scope,jobId:other},y),e=>e.code==='STORAGE');assert.equal((await store.read(scope)).caption,'Conservada')});

test("only local snapshot conflicts use the local conflict subtype",()=>{const local=new MediaDraftConflict(),remote=new MediaError("CONFLICT");assert.equal(local.code,"CONFLICT");assert.ok(local instanceof MediaError);assert.equal(remote instanceof MediaDraftConflict,false)});
