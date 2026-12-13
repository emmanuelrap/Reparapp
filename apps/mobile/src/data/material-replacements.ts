import {ItemError,itemUuid} from '../domain/job-items';import type {MessageScope} from './customer-message';import type {WorkshopReadPort} from './workshop-read';import {SerialQueue,type KeyValueStorage} from './storage';
export type ReplacementRequest={business_id:string;job_id:string;claim_id:string;item_id:string;operation_key:string};
export type MaterialReplacement={business_id:string;claim_id:string;source_job_id:string;source_item_id:string;job_id:string;item_id:string;created_by:string;created_at:string;snapshot:{original:{name:string};replacement:{name:string;store:string|null;purchased_on:string|null;months:number|null;coverage:string|null;exclusions:string|null;item_version:number}}};
export function normalizeReplacement(r:ReplacementRequest){const keys=['business_id','job_id','claim_id','item_id','operation_key'];if(!r||Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||!keys.every(k=>itemUuid(r[k as keyof ReplacementRequest])))throw new ItemError('VALIDATION_ERROR');return {...r};}
function decode(v:unknown,s:MessageScope){const r=v as MaterialReplacement,replacement=r?.snapshot?.replacement;if(!r||r.business_id!==s.businessId||![r.claim_id,r.source_job_id,r.source_item_id,r.job_id,r.item_id,r.created_by].every(itemUuid)||r.source_job_id===r.job_id||r.source_item_id===r.item_id||r.job_id!==s.jobId&&r.source_job_id!==s.jobId||!Number.isFinite(Date.parse(r.created_at))||typeof r.snapshot?.original?.name!=='string'||typeof replacement?.name!=='string'||[replacement.store,replacement.purchased_on].some(v=>v!=null&&typeof v!=='string')||replacement.months!=null&&(!Number.isInteger(replacement.months)||replacement.months<0||replacement.months>120))throw new ItemError('INVALID_DATA');return {...r,snapshot:{...r.snapshot,replacement:{...replacement,store:replacement.store??null,purchased_on:replacement.purchased_on??null,months:replacement.months??null}}};}
export class MaterialReplacements{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async rpc(s:MessageScope,name:string,r:Record<string,unknown>,signal?:AbortSignal){if(![s.actorId,s.businessId,s.jobId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');let result;try{result=await this.port.rpc(name,r,signal);}catch{throw new ItemError('REMOTE_ERROR');}if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==s.actorId)throw new ItemError('SESSION_CHANGED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(result.error)throw new ItemError(result.error.code==='42501'||result.error.code==='42883'||result.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':result.error.code==='P0001'?result.error.message??'REMOTE_ERROR':'REMOTE_ERROR');return result.data;}
 async read(s:MessageScope,signal?:AbortSignal){const r=await this.rpc(s,'read_material_replacements',{business_id:s.businessId,job_id:s.jobId},signal) as {entries:unknown[]};if(!r||!Array.isArray(r.entries)||r.entries.length>101)throw new ItemError('INVALID_DATA');const rows=r.entries.map(x=>decode(x,s));if(new Set(rows.map(x=>x.claim_id)).size!==rows.length)throw new ItemError('INVALID_DATA');return rows;}
 async link(s:MessageScope,input:ReplacementRequest){const r=normalizeReplacement(input);if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw new ItemError('ACCESS_DENIED');const w=await this.rpc(s,'link_material_replacement',r) as {ok:boolean;replayed:boolean;data:unknown};if(w?.ok!==true||typeof w.replayed!=='boolean')throw new ItemError('INVALID_DATA');const entry=decode(w.data,s);if(entry.job_id!==s.jobId||entry.claim_id!==r.claim_id||entry.item_id!==r.item_id||entry.created_by!==s.actorId)throw new ItemError('INVALID_DATA');return entry;}
}
// Coordinates instances in this JS runtime only, not independent processes.
const replacementJournalQueue=new SerialQueue();
export class ReplacementJournal{
 private queue=replacementJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw Error();return `replacement-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private async load(s:MessageScope){
  const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;
  const stored=JSON.parse(raw),prepared=stored?.phase==='prepared';
  const request=normalizeReplacement(prepared?stored.request:stored);
  if(request.business_id!==s.businessId||request.job_id!==s.jobId)throw Error();
  return {request,prepared};
 }
 recover(s:MessageScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 async read(s:MessageScope){return (await this.recover(s))?.request??null;}
 save(s:MessageScope,input:ReplacementRequest,phase:'prepared'|'dispatch'='dispatch'){
  const snapshot=JSON.stringify(input);return this.queue.run(async()=>{try{
   const r=normalizeReplacement(JSON.parse(snapshot));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();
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
