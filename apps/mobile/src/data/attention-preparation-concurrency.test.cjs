const test=require('node:test'),assert=require('node:assert/strict'),{AttentionJournal}=require('./attention.ts'),{commitAttentionChange}=require('./attention-change.ts');
const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',scope={actorId:actor,businessId:actor},request={business_id:actor,job_id:actor,operation_key:a,action:'create',notice_key:null,fingerprint:null,expected_revision:null,title:'Aviso ficticio',scheduled_on:'2026-10-12'};
test('attention preparation retains a persisted request when acknowledgement is lost',async()=>{
 let raw=null,pending=null,sends=0;const storage={async getItem(){return raw},async setItem(k,v){raw=v;throw Error('lost acknowledgement')},async removeItem(){raw=null}},journal=new AttentionJournal(storage);
 await assert.rejects(commitAttentionChange(scope,request,journal,{async write(){sends++}},{onPending(v){pending=v}}));assert.deepEqual(await journal.read(scope),request);assert.deepEqual(pending,request);assert.equal(sends,0);
});
test('attention journal instances cannot accept distinct intents simultaneously in one runtime',async()=>{
 let raw=null,release,observed,block=true;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});const storage={async getItem(){const captured=raw;if(block){block=false;observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}},one=new AttentionJournal(storage),two=new AttentionJournal(storage);
 const creating=one.save(scope,request);await paused;const other=two.save(scope,{...request,operation_key:b}).then(()=>true,()=>false);await new Promise(r=>setTimeout(r,30));release();await creating;assert.equal(await other,false);assert.deepEqual(await one.read(scope),request);
});
