const {test}=require('node:test'),assert=require('node:assert/strict');
const {PaymentDraftStore,emptyPayment}=require('./payment-drafts.ts'),{normalizePayment}=require('../domain/job-payments.ts');
const id='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,jobId:id};
for(const field of ['amount','date','method','note','reason'])test(`pending payment cannot disagree with visible ${field}`,async()=>{
 let raw=null,writes=0,removals=0;const storage={async getItem(){return raw},async setItem(_k,v){writes++;raw=v},async removeItem(){removals++;raw=null}},store=new PaymentDraftStore(storage);
 const voiding=field==='reason';const base=voiding?{...emptyPayment('2026-10-05'),action:'void',paymentId:id,reason:'Motivo original'}:{...emptyPayment('2026-10-05'),amount:'10.00',note:'Nota original'};
 const pending=normalizePayment({business_id:id,job_id:id,operation_key:op,...(voiding?{action:'void',payment_id:id,reason:base.reason}:{action:'record',amount_cents:1000,paid_on:base.date,method:base.method,note:base.note})});
 const changed={amount:'11.00',date:'2026-10-06',method:'card',note:'Otra nota',reason:'Otro motivo'};const invalid={...base,[field]:changed[field],pending};raw=JSON.stringify(invalid);const original=raw;
 await assert.rejects(store.read(scope),e=>e.code==='STORAGE_ERROR');await assert.rejects(store.write(scope,invalid),e=>e.code==='STORAGE_ERROR');assert.equal(raw,original);assert.equal(writes,0);assert.equal(removals,0);
});
test('pending payment accepts equivalent normalized visible fields',async()=>{let raw=null;const store=new PaymentDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}}),draft={...emptyPayment('2026-10-05'),amount:'010,00',note:'  Nota  '},pending=normalizePayment({business_id:id,job_id:id,operation_key:op,action:'record',amount_cents:1000,paid_on:draft.date,method:draft.method,note:'Nota'});await store.write(scope,{...draft,pending});assert.equal((await store.read(scope)).pending.amount_cents,1000);});
