const {test}=require('node:test'),assert=require('node:assert/strict');const {DraftEditSession}=require('./draft-edit-session.ts');
const a={actorId:'a',businessId:'b',jobId:'one'},b={...a,jobId:'two'};
test('late initialization cannot replace the currently selected scope',async()=>{
 let release,started;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r});const calls=[];
 const store={async read(s){if(s.jobId==='one'){started();await gate}return {text:s.jobId}},async writeIfUnchanged(s,base,next){calls.push({s,base,next});return true}};
 const session=new DraftEditSession(store),old=session.initialize(a);await waiting;await session.initialize(b);release();await assert.rejects(old,e=>e.code==='OPERATION_PENDING');await session.write(b,{text:'nueva'});assert.deepEqual(calls[0].base,{text:'two'});
});
test('late write completion cannot replace a newer scope base',async()=>{
 let release,started;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r});const calls=[];
 const store={async read(s){return {text:s.jobId}},async writeIfUnchanged(s,base,next){calls.push({s,base,next});if(s.jobId==='one'){started();await gate}return true}};
 const session=new DraftEditSession(store);await session.initialize(a);const old=session.write(a,{text:'editada'});await waiting;await session.initialize(b);release();await assert.rejects(old,e=>e.code==='OPERATION_PENDING');await session.write(b,{text:'nueva'});assert.deepEqual(calls[1].base,{text:'two'});
});
test('late cleanup or replacement cannot alter the new scope base',async()=>{
 for(const method of ['clear','releasePending','discardIfUnchanged','replaceIfUnchanged']){
  let release,started;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r}),calls=[];const store={async read(s){return {text:s.jobId}},async writeIfUnchanged(s,base,next){calls.push({s,base,next});return true}};
  store[method]=async()=>{started();await gate;return method==='releasePending'?{text:'anterior'}:true};const session=new DraftEditSession(store);await session.initialize(a);
  const old=method==='clear'||method==='releasePending'?session[method](a,'op'):method==='discardIfUnchanged'?session[method](a,{text:'one'}):session[method](a,{text:'one'},{text:'editada'});
  await waiting;await session.initialize(b);release();await assert.rejects(old,e=>e.code==='OPERATION_PENDING');await session.write(b,{text:'nueva'});assert.deepEqual(calls[0].base,{text:'two'},method);
 }
});
test('scope change during uncertain reread prevents an old follow-up write',async()=>{
 let release,started,reads=0,writes=0;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r});const store={async read(s){if(s.jobId==='one'&&++reads===2){started();await gate;}return {text:s.jobId}},async writeIfUnchanged(){writes++;throw Error('uncertain')}};
 const session=new DraftEditSession(store);await session.initialize(a);await assert.rejects(session.write(a,{text:'anterior'}));const pending=session.write(a,{text:'otro'});await waiting;await session.initialize(b);release();await assert.rejects(pending,e=>e.code==='OPERATION_PENDING');assert.equal(writes,1);
});
test('queued replacement and discard use the captures supplied at invocation',async()=>{
 for(const method of ['discardIfUnchanged','replaceIfUnchanged']){
  let release,started;const waiting=new Promise(r=>{started=r}),gate=new Promise(r=>{release=r}),seen=[];const store={async read(){return {text:'base'}},async writeIfUnchanged(){started();await gate;return true},async discardIfUnchanged(_s,d){seen.push(d);return true},async replaceIfUnchanged(_s,old,next){seen.push(old,next);return true}};
  const session=new DraftEditSession(store);await session.initialize(a);const first=session.write(a,{text:'base'});await waiting;const old={text:'original'},next={text:'nueva'},pending=method==='discardIfUnchanged'?session[method](a,old):session[method](a,old,next);old.text='cambiada';next.text='también cambiada';release();await first;await pending;assert.equal(seen[0].text,'original');if(method==='replaceIfUnchanged')assert.equal(seen[1].text,'nueva');
 }
});
