import { SerialQueue, type KeyValueStorage } from './storage';
import { emptyItem, ItemError, itemUuid, itemRequest,normalizeItem, type ItemFields, type ItemRequest } from '../domain/job-items';
export type ItemScope = { actorId: string; businessId: string; jobId: string };
export type ItemDraft = { schema_version: 1; fields: ItemFields; pending: ItemRequest | null };
// Coordinates instances in this JS runtime only, not independent processes.
const jobItemDraftQueue = new SerialQueue();
export class JobItemDraftStore {
  private queue = jobItemDraftQueue;
  constructor(private storage: KeyValueStorage) {}
  private key(s: ItemScope) {
    if (![s.actorId,s.businessId,s.jobId].every(itemUuid)) throw new ItemError('STORAGE_ERROR');
    return `job-item-v1:supabase:${s.actorId}:${s.businessId}:${s.jobId}`;
  }
  private decode(scope: ItemScope, raw: string): ItemDraft {
    const d = JSON.parse(raw) as ItemDraft;
    if (!d || d.schema_version !== 1 || !d.fields || !['service','material'].includes(d.fields.kind)) throw Error();
    for (const [key, exemplar] of Object.entries(emptyItem(d.fields.kind)))
      if (typeof (d.fields as unknown as Record<string, unknown>)[key] !== typeof exemplar) throw Error();
    if (!['workshop','customer'].includes(d.fields.suppliedBy) || !['pending','acquired','used'].includes(d.fields.materialStatus)) throw Error();
    if (d.pending !== null) {
      d.pending = normalizeItem(d.pending);
      if (d.pending.business_id !== scope.businessId || d.pending.job_id !== scope.jobId) throw Error();
      const displayed=itemRequest(d.fields,scope.businessId,scope.jobId,d.pending.operation_key);
      if(JSON.stringify(displayed)!==JSON.stringify(d.pending))throw Error();
    }
    return d;
  }
  read(scope: ItemScope): Promise<ItemDraft | null> {
    return this.queue.run(async () => {
      try {
        const value = await this.storage.getItem(this.key(scope)); if (value === null) return null;
        return this.decode(scope,value);
      } catch { throw new ItemError('STORAGE_ERROR'); }
    });
  }
  write(scope: ItemScope, value: ItemDraft) {
    const serialized = JSON.stringify(value);
    return this.queue.run(async () => {
      try {
        const snapshot=this.decode(scope, serialized);
        const oldRaw=await this.storage.getItem(this.key(scope));if(oldRaw!==null){const old=this.decode(scope,oldRaw);if(old.pending&&JSON.stringify(old)!==JSON.stringify(snapshot))throw new ItemError('OPERATION_PENDING');}
        await this.storage.setItem(this.key(scope), serialized);
      } catch (e) { if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR'); }
    });
  }
  // Conditional operations coordinate this runtime only; independent processes need platform CAS.
  writeIfUnchanged(scope:ItemScope,expected:ItemDraft|null,next:ItemDraft){const base=JSON.stringify(expected),replacement=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(scope),raw=await this.storage.getItem(key),old=raw===null?null:this.decode(scope,raw),checked=this.decode(scope,replacement),previous=expected===null?null:this.decode(scope,base);if(JSON.stringify(old)===JSON.stringify(checked))return true;if(JSON.stringify(old)!==JSON.stringify(previous)||old?.pending)return false;await this.storage.setItem(key,JSON.stringify(checked));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  replaceIfUnchanged(scope:ItemScope,expected:ItemDraft,next:ItemDraft){const base=JSON.stringify(expected),replacement=JSON.stringify(next);return this.queue.run(async()=>{try{const key=this.key(scope),raw=await this.storage.getItem(key);if(raw===null)return false;const old=this.decode(scope,raw),previous=this.decode(scope,base),checked=this.decode(scope,replacement);if(old.pending||checked.pending||JSON.stringify(old)!==JSON.stringify(previous))return false;await this.storage.setItem(key,JSON.stringify(checked));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  releasePending(scope:ItemScope,op:string){return this.queue.run(async()=>{try{const key=this.key(scope),raw=await this.storage.getItem(key);if(raw===null)return null;const d=this.decode(scope,raw);if(d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
  discardIfUnchanged(scope:ItemScope,expected:ItemDraft){let snapshot:string;try{snapshot=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const key=this.key(scope),raw=await this.storage.getItem(key);if(raw===null)return false;const d=this.decode(scope,raw);if(d.pending||JSON.stringify(d)!==snapshot)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  clear(scope: ItemScope, confirmedOperationKey?: string) { return this.queue.run(async () => {
    try {
      const key = this.key(scope);
      const value = await this.storage.getItem(key);
      if (value === null) return !confirmedOperationKey;
      const stored = this.decode(scope,value);
      // A confirmation must match its intention; unkeyed cleanup cannot remove one.
      if (confirmedOperationKey ? stored.pending?.operation_key !== confirmedOperationKey : !!stored.pending) return false;
      await this.storage.removeItem(key); return true;
    } catch { throw new ItemError('STORAGE_ERROR'); }
  }); }
}
