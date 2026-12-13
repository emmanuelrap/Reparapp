import { SerialQueue,type KeyValueStorage } from './storage';
import { ItemError,itemUuid } from '../domain/job-items';
import { supplyRequest,normalizeSupplyRequest,type SupplyFields,type CatalogScope,type SupplyKind,type SupplyRequest } from '../domain/supply-catalog';
export type SupplyDraftScope=CatalogScope&{kind:SupplyKind};
export type SupplyDraft={schema_version:1;templateId:string|null;expectedVersion:number|null;fields:SupplyFields;pending:SupplyRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const supplyDraftQueue=new SerialQueue();
export class SupplyDraftStore{
 private queue=supplyDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:SupplyDraftScope){if(![s.actorId,s.businessId].every(itemUuid)||!['store','material'].includes(s.kind))throw new ItemError('STORAGE_ERROR');return `supply-catalog-v1:supabase:${s.actorId}:${s.businessId}:${s.kind}`;}
 private decode(s:SupplyDraftScope,raw:string){const d=JSON.parse(raw) as SupplyDraft;
  if(d.schema_version!==1||!d.fields||!['name','description','price','cost','unit','storeId','phone','address','warrantyMonths','coverage','exclusions'].every(k=>typeof (d.fields as unknown as Record<string,unknown>)[k]==='string'))throw Error();
  if(d.templateId===null?d.expectedVersion!==null:(!itemUuid(d.templateId)||!Number.isSafeInteger(d.expectedVersion)||d.expectedVersion!<1||d.expectedVersion!>2147483646))throw Error();
  if(d.pending!==null){d.pending=normalizeSupplyRequest(d.pending);if(d.pending.kind!==s.kind||d.pending.business_id!==s.businessId||d.pending.template_id!==d.templateId||d.pending.expected_version!==d.expectedVersion)throw Error();if(d.pending.action==='create'||d.pending.action==='update'){const displayed=supplyRequest(d.fields,s,s.kind,d.pending.action,d.templateId,d.expectedVersion,d.pending.operation_key);if(JSON.stringify(displayed)!==JSON.stringify(d.pending))throw Error();}}
  return d;}
 private async load(s:SupplyDraftScope){const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,raw);}
 read(s:SupplyDraftScope):Promise<SupplyDraft|null>{return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:SupplyDraftScope,d:SupplyDraft){const raw=JSON.stringify(d);return this.queue.run(async()=>{try{const key=this.key(s),next=this.decode(s,raw),old=await this.load(s);if(old?.pending&&JSON.stringify(old)!==JSON.stringify(next))throw new ItemError('OPERATION_PENDING');await this.storage.setItem(key,JSON.stringify(next));}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
 // Compare and mutate in this runtime only; independent processes need storage-level transactions.
 releasePending(s:SupplyDraftScope,op:string){return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(!d||d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Checks a screen's base and freezes an intention in the same runtime queue.
 writeIfUnchanged(s:SupplyDraftScope,expected:SupplyDraft|null,next:SupplyDraft){const raw=JSON.stringify(next),base=JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),value=this.decode(s,raw),old=await this.load(s);if(JSON.stringify(old)===JSON.stringify(value))return true;if(JSON.stringify(old)!==base||old?.pending)return false;await this.storage.setItem(key,JSON.stringify(value));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 discardIfUnchanged(s:SupplyDraftScope,expected:SupplyDraft){const snapshot=JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(!d||d.pending||JSON.stringify(d)!==snapshot)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 replaceIfUnchanged(s:SupplyDraftScope,expected:SupplyDraft,next:SupplyDraft){const snapshot=JSON.stringify(expected),raw=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s),value=this.decode(s,raw);if(!d||d.pending||value.pending||JSON.stringify(d)!==snapshot)return false;await this.storage.setItem(key,JSON.stringify(value));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:SupplyDraftScope,op?:string){return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(op?(!d||d.pending?.operation_key!==op):!!d?.pending)return false;if(d)await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
