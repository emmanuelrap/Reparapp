import {ItemError,itemUuid} from '../domain/job-items';
import {isCalendarDate} from '../domain/job-followup';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
export type AttentionScope={actorId:string;businessId:string};
export type Notice={notice_key:string;fingerprint:string;job_id:string;title:string;kind:'delivery'|'state'|'claim'|'manual';scheduled_on:string;revision:number};
export type AttentionRequest={business_id:string;job_id:string;operation_key:string;action:'create'|'done'|'snooze';notice_key:string|null;fingerprint:string|null;expected_revision:number|null;title:string|null;scheduled_on:string|null};
const keys=['business_id','job_id','operation_key','action','notice_key','fingerprint','expected_revision','title','scheduled_on'];
const noticeKey=(v:unknown):v is string=>typeof v==='string'&&/^(delivery|state|claim|manual):[0-9a-f-]{36}$/i.test(v)&&itemUuid(v.split(':')[1]);
export function normalizeAttention(r:AttentionRequest){
 if(!r||Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||![r.business_id,r.job_id,r.operation_key].every(itemUuid)||!['create','done','snooze'].includes(r.action))throw new ItemError('VALIDATION_ERROR');
 if(r.scheduled_on!==null&&!isCalendarDate(r.scheduled_on))throw new ItemError('VALIDATION_ERROR','date');
 if(r.action==='create'){
  if(r.notice_key!==null||r.fingerprint!==null||r.expected_revision!==null||typeof r.title!=='string'||!r.title.trim()||r.title!==r.title.trim()||Array.from(r.title).length>200||!r.scheduled_on)throw new ItemError('VALIDATION_ERROR','title');
 }else if(!noticeKey(r.notice_key)||typeof r.fingerprint!=='string'||!/^(?:[0-9a-f]{32}|[1-9][0-9]{0,8})$/.test(r.fingerprint)||!Number.isSafeInteger(r.expected_revision)||r.expected_revision!<0||r.expected_revision!>999999999||r.title!==null||r.action==='done'&&r.scheduled_on!==null||r.action==='snooze'&&!r.scheduled_on)throw new ItemError('VALIDATION_ERROR');
 return {...r};
}
export class AttentionService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async rpc(s:AttentionScope,name:string,r:Record<string,unknown>,signal?:AbortSignal){
  if(![s.actorId,s.businessId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');
  if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  let result;try{result=await this.port.rpc(name,r,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(result.error)throw new ItemError(result.error.code==='42501'||result.error.code==='42883'||result.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':result.error.code==='P0001'?result.error.message??'REMOTE_ERROR':'REMOTE_ERROR');return result.data;
 }
 async read(s:AttentionScope,after:string|null=null,signal?:AbortSignal){
  if(after!==null&&!noticeKey(after))throw new ItemError('VALIDATION_ERROR');
  const r=await this.rpc(s,'read_attention_inbox',{business_id:s.businessId,after_key:after},signal) as {business_id:string;day:string;entries:Notice[];next_key:string|null};
  if(!r||r.business_id!==s.businessId||!isCalendarDate(r.day)||!Array.isArray(r.entries)||r.entries.length>50||r.next_key!==null&&!noticeKey(r.next_key))throw new ItemError('INVALID_DATA');
  let previous=after??'';for(const e of r.entries){if(!e||!noticeKey(e.notice_key)||e.notice_key<=previous||!itemUuid(e.job_id)||typeof e.title!=='string'||!e.title||typeof e.fingerprint!=='string'||!/^(?:[0-9a-f]{32}|[1-9][0-9]{0,8})$/.test(e.fingerprint)||!['delivery','state','claim','manual'].includes(e.kind)||e.notice_key.split(':')[0]!==e.kind||!isCalendarDate(e.scheduled_on)||!Number.isSafeInteger(e.revision)||e.revision<0)throw new ItemError('INVALID_DATA');previous=e.notice_key;}
  if(r.next_key!==null&&(r.entries.length!==50||r.next_key!==r.entries.at(-1)?.notice_key))throw new ItemError('INVALID_DATA');return r;
 }
 async write(s:AttentionScope,input:AttentionRequest){const r=normalizeAttention(input);if(r.business_id!==s.businessId)throw new ItemError('ACCESS_DENIED');
  const w=await this.rpc(s,'write_attention',r) as {ok:boolean;replayed:boolean;data:{business_id:string;job_id:string;actor_id:string;action:string;notice_key:string}};
  if(w?.ok!==true||typeof w.replayed!=='boolean'||!w.data||w.data.business_id!==s.businessId||w.data.actor_id!==s.actorId||w.data.job_id!==r.job_id||w.data.action!==r.action||!noticeKey(w.data.notice_key)||r.notice_key!==null&&w.data.notice_key!==r.notice_key)throw new ItemError('INVALID_DATA');return w.data;
 }
}
// Coordinates instances in this JS runtime only, not independent processes.
const attentionJournalQueue=new SerialQueue();
export class AttentionJournal{
 private queue=attentionJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:AttentionScope){if(![s.actorId,s.businessId].every(itemUuid))throw Error();return `attention-v1:${s.actorId}:${s.businessId}`;}
 private async load(s:AttentionScope){const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const r=normalizeAttention(JSON.parse(raw));if(r.business_id!==s.businessId)throw Error();return r;}
 read(s:AttentionScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 save(s:AttentionScope,input:AttentionRequest){const snapshot=JSON.stringify(input);return this.queue.run(async()=>{try{const r=normalizeAttention(JSON.parse(snapshot));if(r.business_id!==s.businessId)throw Error();const old=await this.load(s);if(old&&JSON.stringify(old)!==JSON.stringify(r))throw Error();await this.storage.setItem(this.key(s),JSON.stringify(r));}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:AttentionScope,op:string){return this.queue.run(async()=>{try{const old=await this.load(s);if(old&&old.operation_key!==op)throw Error();if(old)await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
}
