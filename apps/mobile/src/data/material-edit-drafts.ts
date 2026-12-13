import { SerialQueue, type KeyValueStorage } from './storage';
import { ItemError, itemUuid } from '../domain/job-items';
import { materialEditRequest,normalizeMaterialEdit, type MaterialEditFields, type MaterialEditRequest } from '../domain/material-edit';
import type { ItemScope } from './job-item-drafts';

export type MaterialEditDraft = {schema_version:1; itemId:string; expectedVersion:number; fields:MaterialEditFields; pending:MaterialEditRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const materialEditDraftQueue=new SerialQueue();
export class MaterialEditDraftStore {
  private queue = materialEditDraftQueue;
  constructor(private storage:KeyValueStorage) {}
  private key(scope:ItemScope) {
    if (![scope.actorId,scope.businessId,scope.jobId].every(itemUuid)) throw new ItemError('STORAGE_ERROR');
    return `material-edit-v1:supabase:${scope.actorId}:${scope.businessId}:${scope.jobId}`;
  }
  private decode(scope:ItemScope,raw:string) {
        const d = JSON.parse(raw) as MaterialEditDraft;
        const keys = ['name','description','note','quantity','unit','price','cost','store','purchasedOn','warrantyMonths','coverage','exclusions'];
        if (d.schema_version !== 1 || !itemUuid(d.itemId) || !Number.isInteger(d.expectedVersion) || d.expectedVersion < 1 || d.expectedVersion > 2147483646
          || !d.fields || !keys.every(k => typeof (d.fields as unknown as Record<string,unknown>)[k] === 'string')
          || !['workshop','customer'].includes(d.fields.suppliedBy) || !['pending','acquired','used'].includes(d.fields.materialStatus)) throw Error();
        if (d.pending !== null) {
          d.pending = normalizeMaterialEdit(d.pending);
          if (d.pending.business_id !== scope.businessId || d.pending.job_id !== scope.jobId || d.pending.item_id !== d.itemId || d.pending.expected_item_version !== d.expectedVersion) throw Error();
          const displayed=materialEditRequest(d.fields,{business_id:scope.businessId,job_id:scope.jobId,item_id:d.itemId,operation_key:d.pending.operation_key,expected_item_version:d.expectedVersion});
          if(JSON.stringify(displayed)!==JSON.stringify(d.pending))throw Error();
        }
        return d;
  }
  private async load(scope:ItemScope){const raw=await this.storage.getItem(this.key(scope));return raw===null?null:this.decode(scope,raw);}
  read(scope:ItemScope):Promise<MaterialEditDraft|null>{return this.queue.run(async()=>{try{return await this.load(scope);}catch{throw new ItemError('STORAGE_ERROR');}});}
  write(scope:ItemScope,d:MaterialEditDraft) {
    const value = JSON.stringify(d);
    return this.queue.run(async () => {try {
      const snapshot=this.decode(scope,value),old=await this.load(scope);
      if(old?.pending&&JSON.stringify(old)!==JSON.stringify(snapshot))throw new ItemError('OPERATION_PENDING');await this.storage.setItem(this.key(scope),JSON.stringify(snapshot));
    } catch (e) {if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});
  }
 // A definitive rejection may release only its own durable operation.
 releasePending(s:ItemScope,op:string){return this.queue.run(async()=>{try{const key=this.key(s),d=await this.load(s);if(!d||d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Only discard the exact unsent capture reviewed by the user, within this runtime.
 // Replacing the visible capture is conditional on its durable snapshot in this runtime.
 replaceIfUnchanged(s:ItemScope,expected:MaterialEditDraft,next:MaterialEditDraft){const snapshot=JSON.stringify(expected),raw=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(s),current=await this.load(s),value=this.decode(s,raw);if(!current||current.pending||value.pending||JSON.stringify(current)!==snapshot)return false;await this.storage.setItem(key,JSON.stringify(value));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Compare a screen's base within this runtime, not across processes.
 writeIfUnchanged(scope:ItemScope,expected:MaterialEditDraft|null,next:MaterialEditDraft){const raw=JSON.stringify(next),base=JSON.stringify(expected);return this.queue.run(async()=>{try{const candidate=this.decode(scope,raw),key=this.key(scope),old=await this.load(scope);if(JSON.stringify(old)===JSON.stringify(candidate))return true;if(JSON.stringify(old)!==base||old?.pending)return false;await this.storage.setItem(key,JSON.stringify(candidate));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 discardIfUnchanged(s:ItemScope,expected:MaterialEditDraft){const snapshot=JSON.stringify(expected);return this.queue.run(async()=>{try{const key=this.key(s),current=await this.load(s);if(!current||current.pending||JSON.stringify(current)!==snapshot)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  clear(scope:ItemScope,operationKey?:string) {
    return this.queue.run(async () => {try {
      const key = this.key(scope),d=await this.load(scope);
      if (operationKey ? (!d||d.pending?.operation_key!==operationKey) : !!d?.pending) return false;
      if(d)await this.storage.removeItem(key); return true;
    } catch {throw new ItemError('STORAGE_ERROR');}});
  }
}
