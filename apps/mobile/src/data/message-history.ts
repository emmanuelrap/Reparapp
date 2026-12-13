import {ItemError,itemUuid} from '../domain/job-items';
import {decodeMessageEntry,decodeMessagePage,normalizePreparation,normalizeMessageCursor,type MessagePreparation,type MessageCursor,type MessageOutcome,type MessageHistoryEntry} from '../domain/message-history';
import type {MessageScope} from './customer-message';
import type {WorkshopReadPort} from './workshop-read';
export class MessageHistoryService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(s:MessageScope,name:string,r:Record<string,unknown>,signal?:AbortSignal){
  if(![s.actorId,s.businessId,s.jobId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  const result=await this.port.rpc(name,r,signal);
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(result.error){const e=result.error;throw new ItemError(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return result.data;
 }
 async list(s:MessageScope,cursor:MessageCursor|null=null,signal?:AbortSignal){return decodeMessagePage(await this.call(s,'read_customer_messages',{business_id:s.businessId,job_id:s.jobId,cursor:normalizeMessageCursor(cursor)},signal),s.businessId,s.jobId);}
 async detail(s:MessageScope,id:string,signal?:AbortSignal){if(!itemUuid(id))throw new ItemError('VALIDATION_ERROR');const r=await this.call(s,'read_customer_messages',{business_id:s.businessId,job_id:s.jobId,preparation_id:id},signal) as {entry:unknown};const e=decodeMessageEntry(r?.entry,s.businessId,s.jobId,true);if(e.id!==id)throw new ItemError('INVALID_DATA');return e;}
 async prepare(s:MessageScope,input:MessagePreparation):Promise<MessageHistoryEntry & {replayed:boolean}>{
  const request=normalizePreparation(input);if(request.business_id!==s.businessId||request.job_id!==s.jobId)throw new ItemError('ACCESS_DENIED');
  const r=await this.call(s,'prepare_customer_message',request) as {ok:boolean;replayed:boolean;data:unknown};if(r?.ok!==true||typeof r.replayed!=='boolean')throw new ItemError('INVALID_DATA');
  const e=decodeMessageEntry(r.data,s.businessId,s.jobId,true);
  const sameArtifact=e.artifact===null?request.artifact===null:request.artifact!==null&&(['name','mime','media_id','page','total_pages','content_text'] as const).every(k=>e.artifact![k]===request.artifact![k]);
  if(e.actor_user_id!==s.actorId||e.content_text!==request.content_text||e.phone!==request.phone||e.channel!==request.channel||!sameArtifact)throw new ItemError('INVALID_DATA');return {...e,replayed:r.replayed};
 }
 async outcome(s:MessageScope,id:string,outcome:Exclude<MessageOutcome,'prepared'>){
  if(!itemUuid(id)||!['opened','unconfirmed','cancelled','downloaded','failed'].includes(outcome))throw new ItemError('VALIDATION_ERROR');
  const r=await this.call(s,'record_customer_message_outcome',{business_id:s.businessId,job_id:s.jobId,preparation_id:id,outcome}) as {ok:boolean;replayed:boolean;data:unknown};if(r?.ok!==true||typeof r.replayed!=='boolean')throw new ItemError('INVALID_DATA');
  const e=decodeMessageEntry(r.data,s.businessId,s.jobId,true);if(e.id!==id||e.actor_user_id!==s.actorId||e.outcome!==outcome)throw new ItemError('INVALID_DATA');return e;
 }
}
