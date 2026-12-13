import {ItemError,itemUuid} from '../domain/job-items';
import {completionMessage,type CompletionNotice,type NoticeHandling} from '../domain/completion-notice';
import {MessageDrafts,type MessageDraft,type MessageScope} from './customer-message';
import {SerialQueue,type KeyValueStorage} from './storage';
import type {CompletionNoticeService} from './completion-notice';
type Capture=Pick<MessageDraft,'phone'|'text'|'includeSummary'>;
export type CompletionAction={eventId:string;operationKey:string;handling:NoticeHandling;before:Capture|null;capture:Capture|null};
const capture=(d:MessageDraft|null):Capture|null=>d?{phone:d.phone,text:d.text,includeSummary:d.includeSummary}:null;
const same=(a:Capture|null,b:Capture|null)=>a===null?b===null:b!==null&&a.phone===b.phone&&a.text===b.text&&a.includeSummary===b.includeSummary;
function valid(input:unknown):CompletionAction{
 const r=input as CompletionAction;
 const validCapture=(v:Capture|null)=>v===null||!!v&&Object.keys(v).length===3&&typeof v.phone==='string'&&Array.from(v.phone).length<=40&&typeof v.text==='string'&&Array.from(v.text).length<=4000&&typeof v.includeSummary==='boolean';
 if(!r||Object.keys(r).length!==5||!itemUuid(r.eventId)||!itemUuid(r.operationKey)||!['used','dismissed'].includes(r.handling)||!validCapture(r.before)||!validCapture(r.capture)||r.handling==='used'&&r.capture===null||r.handling==='dismissed'&&(r.capture!==null||r.before!==null))throw new ItemError('STORAGE_ERROR');
 return r;
}
// Durable acknowledgement is independent from the later external-message preparation.
// Coordinates instances in this JS runtime only, not independent processes.
const completionActionQueue=new SerialQueue();
export class CompletionActions{
 private queue=completionActionQueue;
 constructor(private storage:KeyValueStorage,private drafts:MessageDrafts,private service:Pick<CompletionNoticeService,'handle'>){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `completion-action-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private async load(s:MessageScope){try{const value=await this.storage.getItem(this.key(s));return value===null?null:valid(JSON.parse(value));}catch{throw new ItemError('STORAGE_ERROR');}}
 read(s:MessageScope){return this.queue.run(()=>this.load(s));}
 begin(s:MessageScope,notice:CompletionNotice,handling:NoticeHandling,operationKey:string,draft:MessageDraft|null){return this.queue.run(async()=>{
  if(await this.load(s))throw new ItemError('OPERATION_PENDING');
  if(notice.business_id!==s.businessId||notice.job_id!==s.jobId||notice.handling!==null)throw new ItemError('NOTICE_STALE');
  const action=valid({eventId:notice.event_id,operationKey,handling,before:handling==='used'?capture(draft):null,capture:handling==='used'?{phone:notice.snapshot.phone??'',text:completionMessage(notice),includeSummary:notice.snapshot.settings.include_summary_default}:null});
  // No draft or remote change if storing the intention fails.
  try{await this.storage.setItem(this.key(s),JSON.stringify(action));}catch{throw new ItemError('STORAGE_ERROR');}
  return this.execute(s,action);
 });}
 retry(s:MessageScope){return this.queue.run(async()=>{const action=await this.load(s);if(!action)throw new ItemError('NO_PENDING_ACTION');return this.execute(s,action);});}
 private async execute(s:MessageScope,action:CompletionAction){
  if(action.capture){const old=await this.drafts.read(s);
   if(!same(capture(old),action.capture)){
    if(!same(capture(old),action.before))throw new ItemError('CAPTURE_CHANGED');
    if(!await this.drafts.replaceIfUnchanged(s,old,{...(old??{lastAttempt:null}),...action.capture,template:'completed'}))throw new ItemError('CAPTURE_CHANGED');
   }
  }
  const entry=await this.service.handle(s,action.eventId,action.operationKey,action.handling);
  try{await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}
  return entry;
 }
 // Explicit human resolution of stale/conflicting acknowledgement; never removes the message.
 release(s:MessageScope,operationKey:string){return this.queue.run(async()=>{const action=await this.load(s);if(action&&action.operationKey!==operationKey)throw new ItemError('OPERATION_PENDING');try{await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
}
