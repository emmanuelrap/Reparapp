import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decodePaymentEntry,normalizePayment} from './job-payments';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
test('payment notes and void reasons use database character limits',()=>{
 const text='🔧'.repeat(1200);
 const entry={id,business_id:id,job_id:id,kind:'payment',amount_cents:100,paid_on:'2026-10-05',method:'cash',note:text,relates_to:null,reason:null,created_by:id,created_at:'2026-10-05T12:00:00Z'};
 assert.equal(decodePaymentEntry(entry,id,id).note,text);
 const record=normalizePayment({business_id:id,job_id:id,operation_key:id,action:'record',amount_cents:100,paid_on:'2026-10-05',method:'cash',note:text});assert.equal(record.action==='record'&&record.note,text);
 const voidRequest=normalizePayment({business_id:id,job_id:id,operation_key:id,action:'void',payment_id:other,reason:text});assert.equal(voidRequest.action==='void'&&voidRequest.reason,text);
 assert.equal(decodePaymentEntry({...entry,id:other,kind:'void',note:null,reason:text,relates_to:id},id,id).reason,text);
 assert.throws(()=>decodePaymentEntry({...entry,note:'🔧'.repeat(2001)},id,id),{code:'INVALID_DATA'});
});
