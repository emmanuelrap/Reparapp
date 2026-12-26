const {test}=require('node:test'),assert=require('node:assert/strict');const {MessageDraftSession}=require('./customer-message.ts');
test('dos editores no sobrescriben el borrador ajena y el editor conserva sus datos',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};let raw=null;
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}},a=new MessageDraftSession(storage),b=new MessageDraftSession(storage),initial={phone:'',text:'Original',template:'received',includeSummary:false,lastAttempt:null};
 await a.initialize(scope);await a.write(scope,initial);await b.initialize(scope);
 const own={...initial,phone:'3111234567'};await a.write(scope,{...initial,text:'Texto nuevo'});await assert.rejects(b.write(scope,own),e=>e.code==='CAPTURE_CHANGED');
 assert.equal((await a.read(scope)).text,'Texto nuevo');assert.equal(own.phone,'3111234567');
});
test('una misma sesión serializa ediciones sucesivas sin falso conflicto',async()=>{
 const id='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,jobId:id};let raw=null;const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}},a=new MessageDraftSession(storage),draft={phone:'',text:'A',template:'received',includeSummary:false,lastAttempt:null};
 await a.initialize(scope);await Promise.all([a.write(scope,draft),a.write(scope,{...draft,text:'B'})]);assert.equal((await a.read(scope)).text,'B');
});
