const test=require('node:test'),assert=require('node:assert/strict');const {SetupJournal}=require('./business-setup.ts'),{SubscriptionJournal}=require('./subscriptions.ts'),{normalizeLocationRequest}=require('../domain/business-locations.ts');
test('journal instances cannot both create distinct pending intents in one runtime',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003',scope={actorId:actor,businessId:actor};
 for(const kind of ['setup','subscription']){
  const first=kind==='setup'?{business_id:actor,operation_key:a,action:'create',name:'Primero',timezone:'America/Mexico_City',sector:'mobile'}:{business_id:actor,action:'checkout',operation_key:a,plan_code:'personal',months:1,expected_version:0,price_version:1,quoted_amount_cents:29900,acknowledge_simulation:true};
  const second={...first,operation_key:b};let raw=null,release,observed,block=true;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});
  const storage={async getItem(){const captured=raw;if(block){block=false;observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}};
  const one=kind==='setup'?new SetupJournal(storage,normalizeLocationRequest,'test'):new SubscriptionJournal(storage),two=kind==='setup'?new SetupJournal(storage,normalizeLocationRequest,'test'):new SubscriptionJournal(storage);
  const write=(j,r)=>kind==='setup'?j.write(actor,r,actor):j.begin(scope,r),read=(j)=>kind==='setup'?j.read(actor,actor):j.read(scope);
  const creating=write(one,first);await paused;const other=write(two,second).then(()=>true,()=>false);await new Promise(r=>setTimeout(r,30));release();await creating;assert.equal(await other,false,kind);assert.deepEqual(await read(one),first,kind);
 }
});
