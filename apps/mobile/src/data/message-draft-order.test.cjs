const {test}=require('node:test'),assert=require('node:assert/strict');const {MessageDrafts}=require('./customer-message.ts');
test('escrituras de instancias distintas conservan la última borrador en orden de solicitud',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};let raw=null,release,started;const entered=new Promise(r=>{started=r}),wait=new Promise(r=>{release=r});let count=0;
 const storage={async getItem(){return raw},async setItem(k,v){if(++count===1){started();await wait}raw=v},async removeItem(){raw=null}};
 const a=new MessageDrafts(storage),b=new MessageDrafts(storage),draft={phone:'',text:'Primero',template:'received',includeSummary:false,lastAttempt:null};
 const first=a.write(scope,draft);await entered;const second=b.write(scope,{...draft,text:'Segundo'});await Promise.resolve();release();await Promise.all([first,second]);
 assert.equal((await b.read(scope)).text,'Segundo');
});
