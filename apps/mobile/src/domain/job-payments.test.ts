import assert from 'node:assert/strict';
import {test} from 'node:test';
import {paymentBalance,paymentAmount,normalizePayment,decodePaymentSummary,type PaymentEntry} from './job-payments';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const request={business_id:id,job_id:id,operation_key:id,action:'record',amount_cents:10000,paid_on:'2026-10-05',method:'cash',note:' note '};
const entry:PaymentEntry={id,business_id:id,job_id:id,kind:'payment',amount_cents:10000,paid_on:'2026-10-05',method:'cash',note:null,relates_to:null,reason:null,created_by:id,created_at:'2026-10-05T12:00:00Z'};
const summary=()=>({business_id:id,job_id:id,job_version:2,status:'new',day:'2026-10-05',item_count:1,unpriced_count:0,total_registered_cents:20000,paid_cents:10000,entries:[entry]});
test('payment balance distinguishes current total, unknown, zero, partial, covered and credit',()=>{
 const s=summary();assert.equal(paymentBalance(s).label,'Pago parcial');
 assert.equal(paymentBalance({...s,item_count:0}).balance,null);assert.equal(paymentBalance({...s,unpriced_count:1}).label,'Saldo sin determinar');
 assert.equal(paymentBalance({...s,paid_cents:0}).label,'Sin pagos');assert.equal(paymentBalance({...s,paid_cents:20000}).label,'Pagado');
 assert.deepEqual(paymentBalance({...s,paid_cents:25000}),{complete:true,balance:-5000,label:'Saldo a favor'});
 assert.equal(paymentBalance({...s,paid_cents:0,total_registered_cents:0}).label,'Sin importe por cobrar');
 assert.equal(paymentBalance({...s,total_registered_cents:30000}).balance,20000);
});
test('payment amount uses exact cents; request rejects zero, extra precision, actor and ambiguous dates',()=>{
 assert.equal(paymentAmount('10,25'),1025);assert.equal(paymentAmount('1000000'),100000000);
 assert.equal((normalizePayment(request) as {note:string}).note,'note');
 for(const text of ['','-1','1.001','1e2','1000001'])assert.throws(()=>paymentAmount(text));
 for(const change of [{amount_cents:0},{amount_cents:1.5},{amount_cents:100000001},{paid_on:'2026-02-30'},{method:'crypto'},{actor_id:other},{business_id:'bad'}])assert.throws(()=>normalizePayment({...request,...change}));
 assert.throws(()=>normalizePayment({business_id:id,job_id:id,operation_key:id,action:'void',payment_id:id,reason:' '}));
});
test('summary validates ledger sum, dates, order, scope and single correction per payment',()=>{
 assert.equal(decodePaymentSummary(summary(),id,id).paid_cents,10000);
 const v={...entry,id:other,kind:'void',relates_to:id,reason:'Wrong amount',created_at:'2026-10-05T13:00:00Z'};
 assert.equal(decodePaymentSummary({...summary(),paid_cents:0,entries:[entry,v]},id,id).paid_cents,0);
 for(const change of [{paid_cents:0},{entries:[entry,entry]},{item_count:501},{unpriced_count:2},{entries:[{...entry,business_id:other}]},{entries:[{...entry,paid_on:'2026-10-06'}]},{paid_cents:0,entries:[entry,{...v,amount_cents:1}]},{paid_cents:0,entries:[v,entry]},{paid_cents:0,entries:[{...v,relates_to:other}]}])assert.throws(()=>decodePaymentSummary({...summary(),...change},id,id));
});
