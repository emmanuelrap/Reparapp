import {ItemError,itemUuid} from '../domain/job-items';
import {JobEstimates} from './job-estimates';
import type {MessageScope} from './customer-message';
export type BusinessSummary={as_of:string;currency:'MXN';balance_cents:number;jobs_with_balance:number;jobs_without_total:number;open_claims:number;pending_estimates:number;due_soon:number;overdue:number};
export type BusinessExport={format:'work-records-v1';business_id:string;exported_at:string;sections:Record<string,Record<string,unknown>[]>};
const sections=['customers','assets','jobs','job_assets','items','payments','claims','estimates','estimate_responses'];
export class BusinessReport{
 constructor(private service:JobEstimates){}
 async summary(scope:Pick<MessageScope,'actorId'|'businessId'>,signal?:AbortSignal){
  const r=await this.service.rpc(scope,'read_business_summary',{business_id:scope.businessId},signal) as BusinessSummary;
  if(!r||r.currency!=='MXN'||!Number.isFinite(Date.parse(r.as_of))||['balance_cents','jobs_with_balance','jobs_without_total','open_claims','pending_estimates','due_soon','overdue'].some(k=>!Number.isSafeInteger(r[k as keyof BusinessSummary])||Number(r[k as keyof BusinessSummary])<0))throw new ItemError('INVALID_DATA');return r;
 }
 async export(scope:Pick<MessageScope,'actorId'|'businessId'>){
  const r=await this.service.rpc(scope,'export_business_records',{business_id:scope.businessId}) as BusinessExport;
  if(!r||r.format!=='work-records-v1'||r.business_id!==scope.businessId||!Number.isFinite(Date.parse(r.exported_at))||!r.sections||Object.keys(r.sections).length!==sections.length)throw new ItemError('INVALID_DATA');
  for(const name of sections){const rows=r.sections[name];if(!Array.isArray(rows)||rows.length>10000||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)||row.business_id!==scope.businessId))throw new ItemError('INVALID_DATA');}
  return {format:r.format,business_id:r.business_id,exported_at:r.exported_at,sections:r.sections};
 }
}
export function exportDocument(snapshot:BusinessExport){
 if(!snapshot||snapshot.format!=='work-records-v1'||!itemUuid(snapshot.business_id))throw new ItemError('INVALID_DATA');
 const text=JSON.stringify(snapshot,null,2);if(text.length>10000000)throw new ItemError('EXPORT_TOO_LARGE');return text;
}
