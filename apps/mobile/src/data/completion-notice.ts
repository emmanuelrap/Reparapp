import {ItemError,itemUuid} from '../domain/job-items';
import {decodeCompletionNotice,type NoticeHandling} from '../domain/completion-notice';
import type {MessageScope} from './customer-message';
import type {WorkshopReadPort} from './workshop-read';
export class CompletionNoticeService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(scope:MessageScope,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(![scope.actorId,scope.businessId,scope.jobId].every(itemUuid)||await this.actor()!==scope.actorId)throw new ItemError('ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  const result=await this.port.rpc(name,request,signal);
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==scope.actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(result.error){const e=result.error;throw new ItemError(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return result.data;
 }
 async read(scope:MessageScope,signal?:AbortSignal){
  const r=await this.call(scope,'read_completion_notice',{business_id:scope.businessId,job_id:scope.jobId},signal) as {entry:unknown};
  if(!r||!Object.hasOwn(r,'entry')||Object.keys(r).length!==1)throw new ItemError('INVALID_DATA');
  return r.entry===null?null:decodeCompletionNotice(r.entry,scope.businessId,scope.jobId);
 }
 async handle(scope:MessageScope,eventId:string,operationKey:string,handling:NoticeHandling){
  if(!itemUuid(eventId)||!itemUuid(operationKey)||!['used','dismissed'].includes(handling))throw new ItemError('VALIDATION_ERROR');
  const r=await this.call(scope,'handle_completion_notice',{business_id:scope.businessId,job_id:scope.jobId,event_id:eventId,operation_key:operationKey,handling}) as {ok:boolean;replayed:boolean;data:unknown};
  if(r?.ok!==true||typeof r.replayed!=='boolean')throw new ItemError('INVALID_DATA');const entry=decodeCompletionNotice(r.data,scope.businessId,scope.jobId);
  if(entry.event_id!==eventId||entry.handling!==handling||entry.handled_by!==scope.actorId)throw new ItemError('INVALID_DATA');return entry;
 }
}
