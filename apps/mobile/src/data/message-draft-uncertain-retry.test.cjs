const {test}=require('node:test'),assert=require('node:assert/strict');const {MessageDraftSession}=require('./customer-message.ts');
test('reintento de escritura persistida pero rechazada reconoce borrador exacta',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},draft={phone:'',text:'Borrador',template:'received',includeSummary:false,lastAttempt:null};let raw=null,fail=true,writes=0;
 const storage={async getItem(){return raw},async setItem(k,v){writes++;raw=v;if(fail){fail=false;throw Error('respuesta perdida')}},async removeItem(){raw=null}},editor=new MessageDraftSession(storage);
 await editor.initialize(scope);await assert.rejects(editor.write(scope,draft),e=>e.code==='STORAGE_ERROR');await editor.write(scope,draft);assert.equal(writes,1);assert.deepEqual(await editor.read(scope),draft);
});
