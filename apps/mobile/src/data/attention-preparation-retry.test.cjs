const test=require('node:test'),assert=require('node:assert/strict'),{AttentionJournal}=require('./attention.ts'),{commitAttentionChange}=require('./attention-change.ts');
test('attention retry keeps the exact request after uncertain local persistence',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',key='00000000-0000-4000-8000-000000000002',scope={actorId:actor,businessId:actor},request={business_id:actor,job_id:actor,operation_key:key,action:'create',notice_key:null,fingerprint:null,expected_revision:null,title:'Aviso ficticio',scheduled_on:'2026-10-12'};
 let raw=null,first=true,pending=null,sends=0,sent=null,confirmed=0;const storage={async getItem(){return raw},async setItem(k,v){raw=v;if(first){first=false;throw Error('lost acknowledgement')}},async removeItem(){raw=null}},journal=new AttentionJournal(storage),service={async write(s,r){sends++;sent=r}},options={onPending(v){pending=v},async confirmed(){confirmed++}};
 await assert.rejects(commitAttentionChange(scope,request,journal,service,options));assert.deepEqual(pending,request);assert.deepEqual(await journal.read(scope),request);assert.equal(sends,0);assert.equal(confirmed,0);
 await commitAttentionChange(scope,pending,journal,service,options);assert.equal(sends,1);assert.deepEqual(sent,request);assert.equal(await journal.read(scope),null);assert.equal(confirmed,1);
});
