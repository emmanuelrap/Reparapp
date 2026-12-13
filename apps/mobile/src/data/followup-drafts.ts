import { SerialQueue, type KeyValueStorage } from './storage';
import { ItemError, itemUuid } from '../domain/job-items';
import { normalizeFollowup, jobTransitions, type FollowupRequest } from '../domain/job-followup';
import type { ItemScope } from './job-item-drafts';
import { decodeFollowupState, type FollowupState } from './job-followup';
export type FollowupDraft = {schema_version:1;action:'set_estimate'|'change_status';base:FollowupState;date:string;status:FollowupState['status'];reason:string;pending:FollowupRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const followupDraftQueue=new SerialQueue();
export class FollowupDraftStore {
 private queue=followupDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:ItemScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `followup-v1:supabase:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private decode(s:ItemScope,raw:string):FollowupDraft{
  const d=JSON.parse(raw) as FollowupDraft;
  if(d.schema_version!==1||!['set_estimate','change_status'].includes(d.action)||!d.base||d.base.job_id!==s.jobId||!Number.isSafeInteger(d.base.job_version)||d.base.job_version<1||
   !Object.hasOwn(jobTransitions,d.status)||!['date','reason'].every(k=>typeof (d as unknown as Record<string,unknown>)[k]==='string'))throw Error();
  d.base=decodeFollowupState(d.base);
  if(d.pending!==null){
   d.pending=normalizeFollowup(d.pending);
   const shown=normalizeFollowup({business_id:s.businessId,job_id:s.jobId,operation_key:d.pending.operation_key,expected_job_version:d.base.job_version,action:d.action,...(d.action==='set_estimate'?{planned_delivery_date:d.date.trim()||null}:{status:d.status,reason:d.reason,delivered_on:d.status==='delivered'?d.date.trim()||null:null})});
   if(JSON.stringify(shown)!==JSON.stringify(d.pending))throw Error();
  }
  return d;
 }
 read(s:ItemScope):Promise<FollowupDraft|null>{return this.queue.run(async()=>{try{
  const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,raw);
 }catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:ItemScope,d:FollowupDraft){const value=JSON.stringify(d);return this.queue.run(async()=>{try{const key=this.key(s),checked=this.decode(s,value),oldRaw=await this.storage.getItem(key);if(oldRaw!==null){const old=this.decode(s,oldRaw);if(old.pending&&JSON.stringify(old)!==JSON.stringify(checked))throw new ItemError('OPERATION_PENDING');}await this.storage.setItem(key,JSON.stringify(checked));}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
 // These checks serialize within this runtime, not across independent processes.
 releasePending(s:ItemScope,op:string){return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return null;const d=this.decode(s,raw);if(d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Compare a screen's base under this runtime's queue.
 writeIfUnchanged(s:ItemScope,expected:FollowupDraft|null,next:FollowupDraft){const raw=JSON.stringify(next),base=expected===null?null:JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),checked=this.decode(s,raw),expectedValue=base===null?null:this.decode(s,base),oldRaw=await this.storage.getItem(key),old=oldRaw===null?null:this.decode(s,oldRaw),value=JSON.stringify(checked);if(JSON.stringify(old)===value)return true;if(JSON.stringify(old)!==JSON.stringify(expectedValue)||old?.pending)return false;await this.storage.setItem(key,value);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 discardIfUnchanged(s:ItemScope,expected:FollowupDraft){const snapshot=JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return false;const current=this.decode(s,raw),checked=this.decode(s,snapshot);if(current.pending||JSON.stringify(current)!==JSON.stringify(checked))return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 replaceIfUnchanged(s:ItemScope,expected:FollowupDraft,next:FollowupDraft){const snapshot=JSON.stringify(expected),replacementRaw=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return false;const current=this.decode(s,raw),checked=this.decode(s,snapshot),replacement=this.decode(s,replacementRaw);if(current.pending||replacement.pending||JSON.stringify(current)!==JSON.stringify(checked))return false;await this.storage.setItem(key,JSON.stringify(replacement));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:ItemScope,op?:string){return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return !op;const d=this.decode(s,raw);if(op?d.pending?.operation_key!==op:!!d.pending)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
