import assert from 'node:assert/strict';import {test} from 'node:test';
import {WorkshopReader,type WorkshopReadPort} from './workshop-read';
import {createSeed} from './seed';
import {decodeJobFinancialBatch,jobFinancialText,type JobFinancialSummary} from '../domain/job-financial-batch';
const seed=createSeed(),member=seed.business_members.find(m=>m.is_active&&m.role==='owner')!,actor=member.user_id,biz=member.business_id;
const job=seed.jobs.find(j=>j.business_id===biz)!,refs=[{id:job.id,version:job.version,status:job.status}];
const summary:JobFinancialSummary={business_id:biz,job_id:job.id,job_version:job.version,status:job.status,item_count:2,unpriced_count:0,total_registered_cents:30000,paid_cents:10000,entry_count:1};
const payload=(items=[summary])=>({business_id:biz,day:'2026-10-12',items});
function setup(rpc:NonNullable<WorkshopReadPort['rpc']>,revoked=()=>false){return new WorkshopReader({rpc,async read(table){return {error:null,data:table==='profiles'?[{id:actor,name:'Prueba',username:null}]:revoked()?[]:[{...member,business:seed.businesses.find(b=>b.id===biz)}]};}});}
test('financial page uses one batch RPC and binds exact job versions, state and scope',async()=>{
 let calls=0;const signal=new AbortController().signal;
 const reader=setup(async(name,request,s)=>{calls++;assert.equal(name,'read_job_payment_summaries');assert.deepEqual(request,{business_id:biz,job_ids:[job.id]});assert.equal(s,signal);return {error:null,data:payload()};});
 assert.deepEqual(await reader.paymentSummaries(actor,biz,refs,signal),[summary]);assert.equal(calls,1);
 assert.deepEqual(await reader.paymentSummaries(actor,biz,[],signal),[]);assert.equal(calls,1);
});
test('twenty jobs still require exactly one financial RPC',async()=>{
 const page=Array.from({length:20},(_,i)=>({...refs[0],id:`00000000-0000-4000-8000-${String(i+100).padStart(12,'0')}`}));let calls=0;
 const reader=setup(async(_name,request)=>{calls++;assert.equal((request.job_ids as string[]).length,20);return {error:null,data:payload(page.map(j=>({...summary,job_id:j.id})))};});
 assert.equal((await reader.paymentSummaries(actor,biz,page)).length,20);assert.equal(calls,1);
});
test('financial page rejects missing, duplicate, foreign, outdated and malformed summaries',()=>{
 for(const items of [[],[summary,summary],[{...summary,job_id:actor}],[{...summary,business_id:actor}],[{...summary,job_version:job.version+1}],[{...summary,status:'delivered'}],[{...summary,unpriced_count:3}],[{...summary,item_count:501}],[{...summary,total_registered_cents:-1}],[{...summary,paid_cents:100000001}]])assert.throws(()=>decodeJobFinancialBatch(payload(items as JobFinancialSummary[]),biz,refs));
 assert.throws(()=>decodeJobFinancialBatch({...payload(),day:'2026-02-30'},biz,refs));
});
test('batch cancels dispatch/results, normalizes transport and rejects revoked access',async()=>{
 const c=new AbortController();c.abort();let calls=0;
 const reader=setup(async()=>{calls++;return {error:null,data:payload()};});
 await assert.rejects(reader.paymentSummaries(actor,biz,refs,c.signal),{code:'UNAVAILABLE'});assert.equal(calls,0);
 const during=new AbortController();await assert.rejects(setup(async()=>{during.abort();return {error:null,data:payload()};}).paymentSummaries(actor,biz,refs,during.signal),{code:'UNAVAILABLE'});
 await assert.rejects(setup(async()=>{throw new TypeError('Network');}).paymentSummaries(actor,biz,refs),{code:'UNAVAILABLE'});
 let revoked=false;await assert.rejects(setup(async()=>{revoked=true;return {error:null,data:payload()};},()=>revoked).paymentSummaries(actor,biz,refs),{code:'NO_ACCESS'});
 await assert.rejects(setup(async()=>({data:null,error:{code:'42883'}})).paymentSummaries(actor,biz,refs),{code:'SETUP_REQUIRED'});
});
test('batch bounds and duplicates fail before RPC; lost response retries the same IDs',async()=>{
 let calls=0;const reader=setup(async()=>{if(++calls===1)throw Error('Lost');return {error:null,data:payload()};});
 for(const r of [[...refs,...refs],Array(21).fill(refs[0])])await assert.rejects(reader.paymentSummaries(actor,biz,r));assert.equal(calls,0);
 await assert.rejects(reader.paymentSummaries(actor,biz,refs),{code:'UNAVAILABLE'});assert.deepEqual(await reader.paymentSummaries(actor,biz,refs),[summary]);assert.equal(calls,2);
});
test('financial label distinguishes unknown, zero, partial, paid and credit without using operational state',()=>{
 for(const [patch,label,detail] of [
  [{item_count:0,total_registered_cents:0,paid_cents:0},'Saldo sin determinar','Sin conceptos registrados'],
  [{unpriced_count:1},'Saldo sin determinar','1 concepto sin precio'],
  [{total_registered_cents:0,paid_cents:0},'Sin importe por cobrar','Sin saldo pendiente'],
  [{paid_cents:0},'Sin pagos','Pendiente: $300.00'],
  [{paid_cents:10000},'Pago parcial','Pendiente: $200.00'],
  [{paid_cents:30000},'Pagado','Sin saldo pendiente'],
  [{paid_cents:35000},'Saldo a favor','A favor: $50.00'],
 ] as const){const text=jobFinancialText({...summary,...patch});assert.equal(text.label,label);assert.equal(text.detail,detail);}
});
