import {ItemError,itemUuid} from '../domain/job-items';
import type {MessageScope} from './customer-message';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';

export type InterventionRequest={business_id:string;job_id:string;claim_id:string;expected_version:number;operation_key:string};
export type ClaimIntervention={business_id:string;claim_id:string;source_job_id:string;job_id:string;created_by:string;created_at:string};
export function normalizeIntervention(r:InterventionRequest):InterventionRequest{
 const keys=['business_id','job_id','claim_id','expected_version','operation_key'];
 if(!r||Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||![r.business_id,r.job_id,r.claim_id,r.operation_key].every(itemUuid)||!Number.isSafeInteger(r.expected_version)||r.expected_version<1||r.expected_version>999999999)throw new ItemError('VALIDATION_ERROR');
 return {...r};
}
function decode(value:unknown,s:MessageScope):ClaimIntervention{
 const r=value as ClaimIntervention;
 if(!r||r.business_id!==s.businessId||![r.claim_id,r.source_job_id,r.job_id,r.created_by].every(itemUuid)||r.source_job_id===r.job_id||r.source_job_id!==s.jobId&&r.job_id!==s.jobId||!Number.isFinite(Date.parse(r.created_at)))throw new ItemError('INVALID_DATA');return r;
}
export class ClaimInterventions{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async rpc(s:MessageScope,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(![s.actorId,s.businessId,s.jobId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  let r;try{r=await this.port.rpc(name,request,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==s.actorId)throw new ItemError('SESSION_CHANGED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(r.error)throw new ItemError(r.error.code==='42501'||r.error.code==='42883'||r.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':r.error.code==='P0001'?r.error.message??'REMOTE_ERROR':'REMOTE_ERROR');return r.data;
 }
 async read(s:MessageScope,signal?:AbortSignal){
  const r=await this.rpc(s,'read_claim_interventions',{business_id:s.businessId,job_id:s.jobId},signal) as {entries:unknown[]};
  if(!r||!Array.isArray(r.entries)||r.entries.length>101)throw new ItemError('INVALID_DATA');
  const entries=r.entries.map(v=>decode(v,s));if(new Set(entries.map(e=>e.claim_id)).size!==entries.length)throw new ItemError('INVALID_DATA');return entries;
 }
 async create(s:MessageScope,input:InterventionRequest){
  const r=normalizeIntervention(input);if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw new ItemError('ACCESS_DENIED');
  const w=await this.rpc(s,'create_claim_intervention',r) as {ok:boolean;replayed:boolean;data:unknown};
  if(w?.ok!==true||typeof w.replayed!=='boolean')throw new ItemError('INVALID_DATA');const entry=decode(w.data,s);
  if(entry.source_job_id!==s.jobId||entry.claim_id!==r.claim_id||entry.created_by!==s.actorId)throw new ItemError('INVALID_DATA');return entry;
 }
}
// Coordinates instances in this JS runtime only, not independent processes.
const interventionJournalQueue=new SerialQueue();
export class InterventionJournal{
 private queue=interventionJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `claim-intervention-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private async load(s:MessageScope){const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const r=normalizeIntervention(JSON.parse(raw));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();return r;}
 read(s:MessageScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 save(s:MessageScope,input:InterventionRequest){const snapshot=JSON.stringify(input);return this.queue.run(async()=>{try{const r=normalizeIntervention(JSON.parse(snapshot));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();const old=await this.load(s);if(old&&JSON.stringify(old)!==JSON.stringify(r))throw Error();await this.storage.setItem(this.key(s),JSON.stringify(r));}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:MessageScope,op:string){return this.queue.run(async()=>{try{const old=await this.load(s);if(old&&old.operation_key!==op)throw Error();if(old)await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
}
