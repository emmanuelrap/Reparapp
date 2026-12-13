const test=require('node:test'),assert=require('node:assert/strict'),{EstimateJournal}=require('./job-estimates.ts');
test('estimate journal instances cannot both create different pending intents in one runtime',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',item='00000000-0000-4000-8000-000000000004',scope={actorId:actor,businessId:actor,jobId:actor};
 const first={business_id:actor,job_id:actor,operation_key:a,expected_job_version:2,action:'issue',services:null,lines:[{item_id:item,item_version:1}],estimate_id:null,status:null,channel:null,note:null},second={...first,operation_key:b};let raw=null,release,observed,block=true;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});
 const storage={async getItem(){const captured=raw;if(block){block=false;observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}},one=new EstimateJournal(storage),two=new EstimateJournal(storage);
 const creating=one.save(scope,first);await paused;const other=two.save(scope,second).then(()=>true,()=>false);await new Promise(r=>setTimeout(r,30));release();await creating;assert.equal(await other,false);assert.deepEqual(await one.read(scope),first);
});
