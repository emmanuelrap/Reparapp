const {test}=require('node:test'),assert=require('node:assert/strict');
const {MessageDispatchStore,MessageDispatchController}=require('./message-dispatch.ts'),{MessageDrafts,MessageDraftSession}=require('./customer-message.ts');
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
test('empty stored message capture is an error, not absence',async()=>{
 let raw='',writes=0;const storage={async getItem(){return raw},async setItem(_key,value){writes++;raw=value},async removeItem(){raw=null}},dispatch=new MessageDispatchStore(storage),drafts=new MessageDrafts(storage);
 await assert.rejects(dispatch.read(scope),e=>e.code==='STORAGE_ERROR');
 await assert.rejects(drafts.read(scope),e=>e.code==='STORAGE_ERROR');
 await assert.rejects(drafts.replaceIfUnchanged(scope,null,{phone:'',text:'Nueva',template:'received',includeSummary:false,lastAttempt:null}),e=>e.code==='STORAGE_ERROR');
 assert.equal(writes,0);assert.equal(raw,'');
});
test('corrupted empty dispatch prevents preparation and external effects',async()=>{
 let calls=0,writes=0;const storage={async getItem(){return ''},async setItem(){writes++},async removeItem(){}},service={async prepare(){calls++;throw Error('unexpected')},async outcome(){calls++;throw Error('unexpected')}};
 const controller=new MessageDispatchController(new MessageDispatchStore(storage),service,scope,null);
 const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
 await assert.rejects(controller.prepare(request),e=>e.code==='STORAGE_ERROR');assert.equal(writes,0);assert.equal(calls,0);assert.equal(controller.canOpen,false);
});
test('message comparison keeps the requested base while storage is pending',async()=>{
 let raw=JSON.stringify({phone:'',text:'Original',template:'received',includeSummary:false,lastAttempt:null}),resume,started,writes=0;
 const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{resume=r});const storage={async getItem(){started();await gate;return raw},async setItem(_key,value){writes++;raw=value},async removeItem(){raw=null}},store=new MessageDrafts(storage),expected=JSON.parse(raw),next={...expected,text:'Texto de la primera borrador'};
 const pending=store.replaceIfUnchanged(scope,expected,next);await waiting;raw=JSON.stringify({...expected,text:'Cambio posterior'});expected.text='Cambio posterior';resume();assert.equal(await pending,false);assert.equal(JSON.parse(raw).text,'Cambio posterior');assert.equal(writes,0);
});
test('message editor does not retain mutable caller objects as its confirmed base',async()=>{
 let raw=null;const storage={async getItem(){return raw},async setItem(_key,value){raw=value},async removeItem(){raw=null}},session=new MessageDraftSession(storage),base={phone:'',text:'Original',template:'received',includeSummary:false,lastAttempt:null};
 await session.initialize(scope);await session.write(scope,base);base.text='Modificada después';await session.write(scope,{...base,text:'Siguiente'});assert.equal(JSON.parse(raw).text,'Siguiente');
});
test('message editor snapshots the requested capture before waiting for storage',async()=>{
 let raw=null,release,started,hold=false;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r}),storage={async getItem(){if(hold){hold=false;started();await gate}return raw},async setItem(_key,value){raw=value},async removeItem(){raw=null}},session=new MessageDraftSession(storage),draft={phone:'',text:'Original',template:'received',includeSummary:false,lastAttempt:null};
 await session.initialize(scope);hold=true;const pending=session.write(scope,draft);await waiting;draft.text='Cambio posterior';release();await pending;assert.equal(JSON.parse(raw).text,'Original');
});
test('message session keeps the new scope base after an old write finishes',async()=>{
 const other={...scope,jobId:'00000000-0000-4000-8000-000000000002'},cells=new Map();let release,started,hold=false;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r});const storage={async getItem(key){return cells.get(key)??null},async setItem(key,value){if(hold){hold=false;started();await gate}cells.set(key,value)},async removeItem(key){cells.delete(key)}},session=new MessageDraftSession(storage),draft={phone:'',text:'Anterior',template:'received',includeSummary:false,lastAttempt:null};
 await session.initialize(scope);hold=true;const prior=session.write(scope,draft);await waiting;const change=session.initialize(other);release();await prior;assert.equal(await change,null);await session.write(other,{...draft,text:'Nuevo'});assert.equal((await session.read(other)).text,'Nuevo');
});
