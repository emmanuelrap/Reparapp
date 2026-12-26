const {test}=require('node:test'),assert=require('node:assert/strict');const {MessageDrafts}=require('./customer-message.ts');
test('dos pantallas con la misma borrador pueden sobrescribir cambios posteriores',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};let raw=null;
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const first=new MessageDrafts(storage),second=new MessageDrafts(storage),draft={phone:'',text:'Original',template:'received',includeSummary:false,lastAttempt:null};
 await first.write(scope,draft);const a=await first.read(scope),b=await second.read(scope);
 await first.write(scope,{...a,text:'Cambio en primera pantalla'});await second.write(scope,{...b,phone:'3111234567'});
 const result=await first.read(scope);assert.equal(result.text,'Original');assert.equal(result.phone,'3111234567');
});
