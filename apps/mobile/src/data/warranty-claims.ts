import {ItemError,itemUuid} from '../domain/job-items';
import type {MessageScope} from './customer-message';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
export type ClaimStatus='received'|'reviewing'|'resolved'|'rejected';
export const claimLabels:Record<ClaimStatus,string>={received:'Recibida',reviewing:'En revisión',resolved:'Resuelta',rejected:'No cubierta'};
export type WarrantyClaim={id:string;business_id:string;job_id:string;item_id:string;problem:string;status:ClaimStatus;resolution:string|null;version:number;created_by:string;updated_by:string;created_at:string;updated_at:string;snapshot:{name:string;kind:'service'|'material';item_version:number;months:number|null;coverage:string|null;exclusions:string|null;store:string|null;started_on:string|null}};
export type ClaimRequest={business_id:string;job_id:string;operation_key:string;action:'create'|'transition';claim_id:string|null;item_id:string|null;expected_version:number|null;problem:string|null;status:ClaimStatus;resolution:string|null};
export function normalizeClaim(r:ClaimRequest):ClaimRequest{
 const keys=['business_id','job_id','operation_key','action','claim_id','item_id','expected_version','problem','status','resolution'];
 if(!r||Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||![r.business_id,r.job_id,r.operation_key].every(itemUuid))throw new ItemError('VALIDATION_ERROR');
 const text=(v:unknown,field:string,required=false)=>{if(v===null&&!required)return null;if(typeof v!=='string'||!v.trim()||Array.from(v.trim()).length>2000)throw new ItemError('VALIDATION_ERROR',field);return v.trim();};
 if(r.action==='create'){
  if(!itemUuid(r.item_id)||r.claim_id!==null||r.expected_version!==null||r.status!=='received'||r.resolution!==null)throw new ItemError('VALIDATION_ERROR');
  return {...r,problem:text(r.problem,'problem',true)};
 }
 if(r.action!=='transition'||!itemUuid(r.claim_id)||r.item_id!==null||r.problem!==null||!Number.isSafeInteger(r.expected_version)||r.expected_version!<=0||!['reviewing','resolved','rejected'].includes(r.status)||r.status==='reviewing'&&r.resolution!==null)throw new ItemError('VALIDATION_ERROR');
 return {...r,resolution:text(r.resolution,'resolution',r.status!=='reviewing')};
}
function decode(value:unknown,scope:MessageScope):WarrantyClaim{
 const r=value as WarrantyClaim,s=r?.snapshot;
 if(!r||![r.id,r.item_id,r.created_by,r.updated_by].every(itemUuid)||r.business_id!==scope.businessId||r.job_id!==scope.jobId||!Object.hasOwn(claimLabels,r.status)||!Number.isSafeInteger(r.version)||r.version<1||typeof r.problem!=='string'||!r.problem||Array.from(r.problem).length>2000||!s||typeof s.name!=='string'||!['service','material'].includes(s.kind)||!Number.isSafeInteger(s.item_version)||s.item_version<1||s.months!==null&&(!Number.isInteger(s.months)||s.months<0||s.months>120)||[s.coverage,s.exclusions,s.store,s.started_on,r.resolution].some(v=>v!==null&&typeof v!=='string')||!Number.isFinite(Date.parse(r.created_at))||!Number.isFinite(Date.parse(r.updated_at))||(['resolved','rejected'].includes(r.status)?!r.resolution:r.resolution!==null))throw new ItemError('INVALID_DATA');
 return r;
}
export class WarrantyClaims{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async rpc(scope:MessageScope,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(![scope.actorId,scope.businessId,scope.jobId].every(itemUuid)||await this.actor()!==scope.actorId)throw new ItemError('ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');let r;try{r=await this.port.rpc(name,request,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==scope.actorId)throw new ItemError('SESSION_CHANGED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(r.error)throw new ItemError(r.error.code==='42501'||r.error.code==='42883'||r.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':r.error.code==='P0001'?r.error.message??'REMOTE_ERROR':'REMOTE_ERROR');return r.data;
 }
 async read(scope:MessageScope,signal?:AbortSignal){const r=await this.rpc(scope,'read_warranty_claims',{business_id:scope.businessId,job_id:scope.jobId},signal) as {entries:unknown[]};if(!r||!Array.isArray(r.entries)||r.entries.length>100)throw new ItemError('INVALID_DATA');const entries=r.entries.map(v=>decode(v,scope));if(new Set(entries.map(e=>e.id)).size!==entries.length)throw new ItemError('INVALID_DATA');return entries;}
 async write(scope:MessageScope,input:ClaimRequest){const r=normalizeClaim(input);if(r.business_id!==scope.businessId||r.job_id!==scope.jobId)throw new ItemError('ACCESS_DENIED');const w=await this.rpc(scope,'write_warranty_claim',r) as {ok:boolean;replayed:boolean;data:unknown};if(w?.ok!==true||typeof w.replayed!=='boolean')throw new ItemError('INVALID_DATA');const entry=decode(w.data,scope);if(entry.status!==r.status||entry.updated_by!==scope.actorId||(r.action==='create'?(entry.item_id!==r.item_id||entry.problem!==r.problem||entry.version!==1):(entry.id!==r.claim_id||entry.version!==r.expected_version!+1||entry.resolution!==r.resolution)))throw new ItemError('INVALID_DATA');return entry;}
}
// Coordinates instances in this JS runtime only, not independent processes.
const claimJournalQueue=new SerialQueue();
export class ClaimJournal{
 private queue=claimJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `claim-intent-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private async load(s:MessageScope){
  const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;
  const stored=JSON.parse(raw),prepared=stored?.phase==='prepared';
  const request=normalizeClaim(prepared?stored.request:stored);
  if(request.business_id!==s.businessId||request.job_id!==s.jobId)throw Error();
  return {request,prepared};
 }
 recover(s:MessageScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 async read(s:MessageScope){return (await this.recover(s))?.request??null;}
 save(s:MessageScope,input:ClaimRequest,phase:'prepared'|'dispatch'='dispatch'){
  const snapshot=JSON.stringify(input);return this.queue.run(async()=>{try{
   const r=normalizeClaim(JSON.parse(snapshot));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();
   const old=await this.load(s);
   if(old&&JSON.stringify(old.request)!==JSON.stringify(r))throw Error();
   // Once dispatch is possible, never downgrade to a known-unsent entry.
   if(phase==='prepared'&&old&&!old.prepared)return;
   await this.storage.setItem(this.key(s),JSON.stringify(phase==='prepared'?{phase,request:r}:r));
  }catch{throw new ItemError('STORAGE_ERROR');}});
 }
 clear(s:MessageScope,op:string,onlyPrepared=false){return this.queue.run(async()=>{try{
  const old=await this.load(s);if(old&&(old.request.operation_key!==op||(onlyPrepared&&!old.prepared)))throw Error();
  if(old)await this.storage.removeItem(this.key(s));
 }catch{throw new ItemError('STORAGE_ERROR');}});}
}
