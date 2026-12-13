import {ItemError,itemUuid,money} from './job-items';
import {isCalendarDate,jobTransitions} from './job-followup';
import {paymentBalance,type PaymentSummary} from './job-payments';
import type {JobStatus} from './types';

export type FinancialJobRef={id:string;version:number;status:JobStatus};
export type JobFinancialSummary=Pick<PaymentSummary,'business_id'|'job_id'|'job_version'|'status'|'item_count'|'unpriced_count'|'total_registered_cents'|'paid_cents'> & {entry_count:number};
const bad=():never=>{throw new ItemError('INVALID_DATA');};
export function validateFinancialRefs(jobs:readonly FinancialJobRef[]){
 if(!Array.isArray(jobs)||jobs.length>20||jobs.some(j=>!j||!itemUuid(j.id)||!Number.isSafeInteger(j.version)||j.version<1||!Object.hasOwn(jobTransitions,j.status))||new Set(jobs.map(j=>j.id.toLowerCase())).size!==jobs.length)bad();
}
export function decodeJobFinancialBatch(value:unknown,businessId:string,jobs:readonly FinancialJobRef[]):JobFinancialSummary[]{
 validateFinancialRefs(jobs);
 const r=value as {business_id:string;day:string;items:JobFinancialSummary[]};
 if(!r||r.business_id!==businessId||!isCalendarDate(r.day)||!Array.isArray(r.items)||r.items.length!==jobs.length)bad();
 const expected=new Map(jobs.map(j=>[j.id.toLowerCase(),j]));const seen=new Set<string>();
 return r.items.map(s=>{
  if(!s||!itemUuid(s.job_id)||s.business_id!==businessId)bad();
  const id=s.job_id.toLowerCase(),job=expected.get(id);
  if(!job||seen.has(id)||s.job_version!==job.version||s.status!==job.status)bad();seen.add(id);
  for(const k of ['item_count','unpriced_count','total_registered_cents','paid_cents','entry_count'] as const)if(!Number.isSafeInteger(s[k])||s[k]<0)bad();
  if(s.item_count>500||s.entry_count>500||s.unpriced_count>s.item_count||s.total_registered_cents>(s.item_count-s.unpriced_count)*100000000000||s.paid_cents>s.entry_count*100000000)bad();
  return s;
 });
}
export function jobFinancialText(summary:JobFinancialSummary){
 const {balance,label}=paymentBalance(summary);
 const detail=balance===null?summary.item_count===0?'Sin conceptos registrados':`${summary.unpriced_count} ${summary.unpriced_count===1?'concepto sin precio':'conceptos sin precio'}`:balance<0?`A favor: ${money(-balance)}`:balance===0?'Sin saldo pendiente':`Pendiente: ${money(balance)}`;
 return {label,detail};
}
