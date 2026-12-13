import { normalizePayment, decodePaymentEntry, type PaymentRequest } from '../domain/job-payments';
import { ItemError } from '../domain/job-items';
import type { ItemScope } from './job-item-drafts';
export interface PaymentPort { actor():Promise<string|null>; write(request:PaymentRequest):Promise<{data:unknown;error:{code?:string;message?:string}|null}> }
export class SupabasePayments {
 constructor(private port:PaymentPort){}
 async write(scope:ItemScope,input:unknown){
  const request=normalizePayment(input);if(request.business_id!==scope.businessId||request.job_id!==scope.jobId)throw new ItemError('ACCESS_DENIED');
  try{
   if(await this.port.actor()!==scope.actorId)throw new ItemError('AUTH_REQUIRED');
   const {data,error}=await this.port.write(request);
   const actorAfter=await this.port.actor();if(actorAfter!==scope.actorId)throw new ItemError(actorAfter?'SESSION_CHANGED':'AUTH_REQUIRED');
   if(error){const known=['AUTH_REQUIRED','ACCESS_DENIED','VALIDATION_ERROR','REFERENCE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','JOB_CLOSED','LIMIT_REACHED','ALREADY_VOIDED'];throw new ItemError(error.code==='P0001'&&known.includes(error.message??'')?error.message!:['42501','42883'].includes(error.code??'')||error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR');}
   const result=data as {ok?:boolean;replayed?:boolean;data?:{entry?:unknown;job_version?:number}}|null;
   if(result?.ok!==true||typeof result.replayed!=='boolean'||!result.data||!Number.isSafeInteger(result.data.job_version)||result.data.job_version!<2)throw new ItemError('INVALID_DATA');
   const entry=decodePaymentEntry(result.data.entry,scope.businessId,scope.jobId);
   if(entry.created_by!==scope.actorId||(request.action==='record'?entry.kind!=='payment'||entry.amount_cents!==request.amount_cents||entry.paid_on!==request.paid_on||entry.method!==request.method||entry.note!==request.note:entry.kind!=='void'||entry.relates_to!==request.payment_id||entry.reason!==request.reason))throw new ItemError('INVALID_DATA');
   return {...result.data,entry};
  }catch(e){throw e instanceof ItemError?e:new ItemError('REMOTE_ERROR');}
 }
}
