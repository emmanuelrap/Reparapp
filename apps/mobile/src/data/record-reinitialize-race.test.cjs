const {test}=require('node:test'),assert=require('node:assert/strict');
const {RecordDrafts,RecordDraftSession}=require('./record-drafts.ts');
const id='00000000-0000-4000-8000-000000000001';
test('reinitializing a record editor cannot let an older queued write replace the recovered capture',async()=>{
 let raw=null,hold=false,unblock,entered;const wait=new Promise(r=>entered=r),release=new Promise(r=>unblock=r);
 const storage={async getItem(){return raw},async setItem(_k,v){if(hold){hold=false;entered();await release}raw=v},async removeItem(){raw=null}},scope={actorId:id,businessId:id,recordId:id,kind:'customer'},store=new RecordDrafts(storage),session=new RecordDraftSession(store),fields={name:'Original',phone:'',address:'',description:'',brand:'',model:'',plate:'',internal_note:''},base={version:1,expectedVersion:1,fields,pending:null};
 await store.write(scope,base);await session.initialize(scope);hold=true;
 const first=session.write(scope,{...base,fields:{...fields,name:'Primera'}});await wait;
 const second=session.write(scope,{...base,fields:{...fields,name:'Segunda'}});const reloaded=session.initialize(scope);unblock();
 const outcomes=await Promise.allSettled([first,second,reloaded]);const restored=outcomes[2];assert.equal(outcomes[0].status,'fulfilled');assert.equal(outcomes[1].status,'rejected');assert.equal(restored.status,'fulfilled');assert.equal(restored.value.fields.name,'Primera');assert.equal((await store.read(scope)).fields.name,'Primera');
});
