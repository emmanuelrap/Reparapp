const {test}=require('node:test'),assert=require('node:assert/strict');const {MessageDraftSession,MessageDrafts}=require('./customer-message.ts');
test('un editor no aplica su base a otro negocio o trabajo',async()=>{
 const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',scope={actorId:a,businessId:a,jobId:a},other={...scope,jobId:b},cells=new Map();
 const storage={async getItem(k){return cells.get(k)??null},async setItem(k,v){cells.set(k,v)},async removeItem(k){cells.delete(k)}},session=new MessageDraftSession(storage),otherStore=new MessageDrafts(storage),base={phone:'',text:'Base idéntica',template:'received',includeSummary:false,lastAttempt:null};
 await session.initialize(scope);await session.write(scope,base);await otherStore.write(other,base);
 await assert.rejects(session.write(other,{...base,text:'Borrador equivocada'}));assert.deepEqual(await otherStore.read(other),base);
});

test('una lectura tardía no sustituye el contexto elegido después',async()=>{
 const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',scope={actorId:a,businessId:a,jobId:a},other={...scope,jobId:b};let entered,release,first=true;
 const started=new Promise(r=>{entered=r}),resume=new Promise(r=>{release=r}),cells=new Map();const storage={async getItem(k){if(first){first=false;entered();await resume}return cells.get(k)??null},async setItem(k,v){cells.set(k,v)},async removeItem(k){cells.delete(k)}};
 const session=new MessageDraftSession(storage),old=session.initialize(scope).catch(e=>e);await started;const current=session.initialize(other);release();assert.equal((await old).code,'OPERATION_PENDING');assert.equal(await current,null);
 const draft={phone:'',text:'Otro trabajo',template:'received',includeSummary:false,lastAttempt:null};await session.write(other,draft);await assert.rejects(session.write(scope,draft));assert.deepEqual(await new MessageDrafts(storage).read(other),draft);
});
