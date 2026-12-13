const test=require('node:test'),assert=require('node:assert/strict'),{InterventionJournal}=require('./claim-interventions.ts'),{ReplacementJournal}=require('./material-replacements.ts');
test('related-work journal instances cannot both create different intents in one runtime',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',id='00000000-0000-4000-8000-000000000004',scope={actorId:actor,businessId:actor,jobId:actor};
 for(const kind of ['intervention','replacement']){
  const first=kind==='intervention'?{business_id:actor,job_id:actor,claim_id:id,expected_version:1,operation_key:a}:{business_id:actor,job_id:actor,claim_id:id,item_id:id,operation_key:a},second={...first,operation_key:b};let raw=null,release,observed,block=true;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});
  const storage={async getItem(){const captured=raw;if(block){block=false;observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}},Store=kind==='intervention'?InterventionJournal:ReplacementJournal,one=new Store(storage),two=new Store(storage);
  const creating=one.save(scope,first);await paused;const other=two.save(scope,second).then(()=>true,()=>false);await new Promise(r=>setTimeout(r,30));release();await creating;assert.equal(await other,false,kind);assert.deepEqual(await one.read(scope),first);
 }
});
