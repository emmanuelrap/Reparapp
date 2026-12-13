import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SupabasePayments} from './job-payments';
import {PaymentDraftStore,emptyPayment} from './payment-drafts';
import {normalizePayment,paymentErrorMessage} from '../domain/job-payments';
import {ItemError,itemErrorMessage} from '../domain/job-items';
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,jobId:id};
const request=normalizePayment({business_id:id,job_id:id,operation_key:id,action:'record',amount_cents:100,paid_on:'2026-10-05',method:null,note:null});
const entry={id,business_id:id,job_id:id,kind:'payment',amount_cents:100,paid_on:'2026-10-05',method:null,note:null,relates_to:null,reason:null,created_by:id,created_at:'2026-10-05T12:00:00Z'};
const result={ok:true,replayed:false,data:{entry,job_version:2}};
test('account change errors explain how to reconcile without claiming payment failed',()=>{
 for(const message of [paymentErrorMessage(new ItemError('SESSION_CHANGED')),itemErrorMessage(new ItemError('SESSION_CHANGED'))])assert.match(message,/cuenta anterior.*comprueba el resultado/i);
});
test('payment writer checks actor/scope and full effect before confirming',async()=>{
 let sent=0;const port={async actor(){return id;},async write(){sent++;return{data:result,error:null};}};
 assert.equal((await new SupabasePayments(port).write(scope,request)).entry.amount_cents,100);
 await assert.rejects(new SupabasePayments(port).write({...scope,businessId:other},request),{code:'ACCESS_DENIED'});assert.equal(sent,1);
 await assert.rejects(new SupabasePayments({...port,async actor(){return other;}}).write(scope,request),{code:'AUTH_REQUIRED'});assert.equal(sent,1);
 for(const change of [{amount_cents:200},{kind:'void'},{created_by:other},{note:'unexpected'},{business_id:other}])await assert.rejects(new SupabasePayments({...port,async write(){return{data:{...result,data:{...result.data,entry:{...entry,...change}}},error:null};}}).write(scope,request),{code:'INVALID_DATA'});
});
test('payment response is not confirmed after the authenticated actor changes',async()=>{
 let actor:string|null=id;
 const service=new SupabasePayments({async actor(){return actor;},async write(){actor=other;return {data:result,error:null};}});
 await assert.rejects(service.write(scope,request),{code:'SESSION_CHANGED'});
});
test('payment intent survives account change and reuses its key for a confirmed replay',async()=>{
 let current:string|null=id,calls=0;const sent:unknown[]=[],values=new Map<string,string>();
 const store=new PaymentDraftStore({async getItem(k){return values.get(k)??null;},async setItem(k,v){values.set(k,v);},async removeItem(k){values.delete(k);}});
 const draft={...emptyPayment('2026-10-05'),amount:'1',method:'',pending:request};await store.write(scope,draft);
 const writer=new SupabasePayments({async actor(){return current;},async write(input){sent.push(input);if(++calls===1)current=other;return {data:{...result,replayed:calls>1},error:null};}});
 await assert.rejects(writer.write(scope,request),{code:'SESSION_CHANGED'});assert.deepEqual((await store.read(scope))?.pending,request);
 current=id;assert.equal((await writer.write(scope,request)).entry.id,id);assert.deepEqual(sent,[request,request]);assert.equal(await store.clear(scope,request.operation_key),true);assert.equal(await store.read(scope),null);
});
test('payment writer separates setup/definitive rejection from uncertain network',async()=>{
 for(const [error,code] of [[{code:'42883'},'SETUP_REQUIRED'],[{code:'P0001',message:'ALREADY_VOIDED'},'ALREADY_VOIDED'],[{code:'500',message:'secret'},'REMOTE_ERROR']] as const)await assert.rejects(new SupabasePayments({async actor(){return id;},async write(){return{data:null,error};}}).write(scope,request),{code});
 await assert.rejects(new SupabasePayments({async actor(){return id;},async write(){throw Error('network');}}).write(scope,request),{code:'REMOTE_ERROR'});
});
test('payment capture restores scoped intent, serializes writes and conditionally clears only confirmation',async()=>{
 const values=new Map<string,string>();const storage={async getItem(k:string){return values.get(k)??null;},async setItem(k:string,v:string){values.set(k,v);},async removeItem(k:string){values.delete(k);}};const store=new PaymentDraftStore(storage);
 const d={...emptyPayment('2026-10-05'),amount:'1',method:'',pending:request};await store.write(scope,d);assert.deepEqual(await store.read(scope),d);assert.equal(await store.read({...scope,actorId:other}),null);
 await store.clear(scope,other);assert.ok(await store.read(scope));await store.clear(scope,id);assert.equal(await store.read(scope),null);
 await assert.rejects(store.write(scope,{...d,pending:{...request,business_id:other}}),{code:'STORAGE_ERROR'});assert.equal(await store.read(scope),null);
 values.clear();const fail=new PaymentDraftStore({...storage,async setItem(){throw Error();}});await assert.rejects(fail.write(scope,d),{code:'STORAGE_ERROR'});
});
