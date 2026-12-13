import { SerialQueue, type KeyValueStorage } from './storage';
import { ItemError, itemUuid } from '../domain/job-items';
import { serviceEditRequest,normalizeServiceEdit, type ServiceEditFields, type ServiceEditRequest } from '../domain/service-edit';
import type { ItemScope } from './job-item-drafts';
export type ServiceEditDraft={schema_version:1;itemId:string;expectedVersion:number;originalStatus:'requested'|'performed';fields:ServiceEditFields;pending:ServiceEditRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const serviceEditDraftQueue=new SerialQueue();
export class ServiceEditDraftStore {
 private queue=serviceEditDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:ItemScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `service-edit-v1:supabase:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private decode(s:ItemScope,raw:string){const d=JSON.parse(raw) as ServiceEditDraft;
 if(d.schema_version!==1||!itemUuid(d.itemId)||!Number.isInteger(d.expectedVersion)||d.expectedVersion<1||!['requested','performed'].includes(d.originalStatus)||!d.fields||!['name','description','note','price','warrantyMonths','coverage','exclusions'].every(k=>typeof (d.fields as unknown as Record<string,unknown>)[k]==='string'))throw Error();
 if(d.fields.templateId!==undefined && (typeof d.fields.templateId!=='string'||(d.fields.templateId!==''&&!itemUuid(d.fields.templateId))))throw Error();
 if(d.pending!==null){d.pending=normalizeServiceEdit(d.pending);if(d.pending.business_id!==s.businessId||d.pending.job_id!==s.jobId||d.pending.item_id!==d.itemId||d.pending.expected_item_version!==d.expectedVersion)throw Error();const displayed=serviceEditRequest(d.fields,{business_id:s.businessId,job_id:s.jobId,item_id:d.itemId,operation_key:d.pending.operation_key,expected_item_version:d.expectedVersion,service_status:d.pending.service_status});if(JSON.stringify(displayed)!==JSON.stringify(d.pending))throw Error();}return d;}
 private async load(s:ItemScope){const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,raw);}
 read(s:ItemScope):Promise<ServiceEditDraft|null>{return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:ItemScope,d:ServiceEditDraft){const value=JSON.stringify(d);return this.queue.run(async()=>{try{
 const snapshot=this.decode(s,value),old=await this.load(s);
 if(old?.pending&&JSON.stringify(old)!==JSON.stringify(snapshot))throw new ItemError('OPERATION_PENDING');await this.storage.setItem(this.key(s),JSON.stringify(snapshot));}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
 // A definitive rejection may release only its own durable operation.
 releasePending(s:ItemScope,op:string){return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(!d||d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Only discard the exact unsent capture reviewed by the user, within this runtime.
 // Replacing the visible capture is conditional on its durable snapshot in this runtime.
 replaceIfUnchanged(s:ItemScope,expected:ServiceEditDraft,next:ServiceEditDraft){const snapshot=JSON.stringify(expected),raw=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(s),current=await this.load(s),value=this.decode(s,raw);if(!current||current.pending||value.pending||JSON.stringify(current)!==snapshot)return false;await this.storage.setItem(key,JSON.stringify(value));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Compare a screen's base within this runtime, not across processes.
 writeIfUnchanged(scope:ItemScope,expected:ServiceEditDraft|null,next:ServiceEditDraft){const raw=JSON.stringify(next),base=JSON.stringify(expected);return this.queue.run(async()=>{try{const candidate=this.decode(scope,raw),key=this.key(scope),old=await this.load(scope);if(JSON.stringify(old)===JSON.stringify(candidate))return true;if(JSON.stringify(old)!==base||old?.pending)return false;await this.storage.setItem(key,JSON.stringify(candidate));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 discardIfUnchanged(s:ItemScope,expected:ServiceEditDraft){const snapshot=JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),current=await this.load(s);if(!current||current.pending||JSON.stringify(current)!==snapshot)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:ItemScope,op?:string){return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(op?(!d||d.pending?.operation_key!==op):!!d?.pending)return false;if(d)await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
