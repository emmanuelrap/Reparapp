const {test}=require('node:test'),assert=require('node:assert/strict');
const {PaymentDraftStore,emptyPayment}=require('./payment-drafts.ts');
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
test('empty corrupt payment capture cannot be mistaken for absence or overwritten',async()=>{
 let raw='',writes=0,deletes=0;const storage={async getItem(){return raw},async setItem(_key,value){writes++;raw=value},async removeItem(){deletes++;raw=null}},store=new PaymentDraftStore(storage),draft=emptyPayment('2026-11-10');
 for(const action of [()=>store.read(scope),()=>store.write(scope,draft),()=>store.writeIfUnchanged(scope,null,draft),()=>store.replaceIfUnchanged(scope,draft,draft),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,draft),()=>store.clear(scope,id)])await assert.rejects(action(),e=>e.code==='STORAGE_ERROR');
 assert.equal(raw,'');assert.equal(writes,0);assert.equal(deletes,0);
});
test('invalid JSON payment objects cannot be overwritten or discarded',async()=>{
 for(const value of ['{}','null','[]']){
  let raw=value,writes=0,deletes=0;const storage={async getItem(){return raw},async setItem(_key,next){writes++;raw=next},async removeItem(){deletes++;raw=null}},store=new PaymentDraftStore(storage),draft=emptyPayment('2026-11-10');
  for(const action of [()=>store.read(scope),()=>store.write(scope,draft),()=>store.writeIfUnchanged(scope,null,draft),()=>store.replaceIfUnchanged(scope,draft,draft),()=>store.releasePending(scope,id),()=>store.discardIfUnchanged(scope,draft),()=>store.clear(scope,id)])await assert.rejects(action(),e=>e.code==='STORAGE_ERROR');
  assert.equal(raw,value);assert.equal(writes,0);assert.equal(deletes,0);
 }
});
test('invalid new payment capture cannot be written over a valid capture',async()=>{
 let raw=null,writes=0;const storage={async getItem(){return raw},async setItem(_key,next){writes++;raw=next},async removeItem(){raw=null}},store=new PaymentDraftStore(storage),draft=emptyPayment('2026-11-10');
 await store.write(scope,draft);const before=raw;for(const action of [()=>store.write(scope,{}),()=>store.writeIfUnchanged(scope,draft,{}),()=>store.replaceIfUnchanged(scope,draft,{})])await assert.rejects(action(),e=>e.code==='STORAGE_ERROR');
 assert.equal(raw,before);assert.equal(writes,1);
});
test('payment write snapshots the requested capture before an asynchronous storage wait',async()=>{
 let raw=null,resume,started;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{resume=r});const storage={async getItem(){started();await gate;return raw},async setItem(_key,value){raw=value},async removeItem(){raw=null}},store=new PaymentDraftStore(storage),draft={...emptyPayment('2026-11-10'),amount:'100'};
 const pending=store.write(scope,draft);await waiting;draft.amount='200';resume();await pending;assert.equal(JSON.parse(raw).amount,'100');
});
test('queued payment comparisons use the originally requested base, not later mutations',async()=>{
 for(const action of ['write','replace','discard']){
  let raw=JSON.stringify({...emptyPayment('2026-11-10'),amount:'100'}),resume,started,writes=0,deletes=0;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{resume=r});const storage={async getItem(){started();await gate;return raw},async setItem(_key,value){writes++;raw=value},async removeItem(){deletes++;raw=null}},store=new PaymentDraftStore(storage),expected=JSON.parse(raw),next={...expected,amount:'300'};
  const pending=action==='write'?store.writeIfUnchanged(scope,expected,next):action==='replace'?store.replaceIfUnchanged(scope,expected,next):store.discardIfUnchanged(scope,expected);
  await waiting;raw=JSON.stringify({...expected,amount:'200'});expected.amount='200';resume();assert.equal(await pending,false);assert.equal(JSON.parse(raw).amount,'200');assert.equal(writes,0);assert.equal(deletes,0);
 }
});
