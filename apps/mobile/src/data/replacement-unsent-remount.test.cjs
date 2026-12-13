const test=require('node:test'),assert=require('node:assert/strict');
const {ReplacementJournal}=require('./material-replacements.ts');
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id},request={business_id:id,job_id:id,claim_id:id,item_id:id,operation_key:id};
for(const removeBeforeError of [false,true])test(`replacement cleanup failure across new journal; removal occurred=${removeBeforeError}`,async()=>{
 let raw=null;const storage={async getItem(){return raw},async setItem(_key,value){raw=value},async removeItem(){if(removeBeforeError)raw=null;throw Error('lost acknowledgement')}};
 const first=new ReplacementJournal(storage);await first.save(scope,request);await assert.rejects(()=>first.clear(scope,request.operation_key));
 const recovered=await new ReplacementJournal(storage).read(scope);
 if(removeBeforeError)assert.equal(recovered,null);else assert.deepEqual(recovered,request);
 if(recovered)assert.deepEqual(Object.keys(recovered).sort(),['business_id','claim_id','item_id','job_id','operation_key']);
});
