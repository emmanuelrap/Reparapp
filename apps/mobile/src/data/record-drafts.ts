import { SerialQueue,type KeyValueStorage } from './storage';
import { ItemError,itemUuid } from '../domain/job-items';
import { normalizeRecordRequest,type RecordKind,type RecordFields,type RecordRequest,recordKeys } from '../domain/customer-records';
export type RecordScope={actorId:string;businessId:string;kind:RecordKind;recordId:string};
export type RecordDraft={version:1;expectedVersion:number;fields:RecordFields;pending:RecordRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const recordDraftQueue=new SerialQueue();
export class RecordDrafts {
  private queue=recordDraftQueue;constructor(private storage:KeyValueStorage){}
  private key(s:RecordScope){if(![s.actorId,s.businessId,s.recordId].every(itemUuid)||!['customer','vehicle'].includes(s.kind))throw new ItemError('STORAGE_ERROR');return `record-v1:${s.actorId}:${s.businessId}:${s.kind}:${s.recordId}`;}
  private decode(s:RecordScope,raw:string):RecordDraft{
    const d=JSON.parse(raw) as RecordDraft;
    if(d.version!==1||!Number.isInteger(d.expectedVersion)||d.expectedVersion<1||d.expectedVersion>2147483646||!d.fields||recordKeys.some(k=>typeof d.fields[k]!=='string')||!('pending' in d))throw Error();
    if(d.fields.serial_number!==undefined&&typeof d.fields.serial_number!=='string')throw Error();
    if(d.pending!==null){
      d.pending=normalizeRecordRequest(d.pending);
      if(d.pending.kind!==s.kind||d.pending.business_id!==s.businessId||d.pending.record_id!==s.recordId||d.pending.expected_version!==d.expectedVersion)throw Error();
      const displayed=normalizeRecordRequest({...d.pending,fields:Object.fromEntries(Object.keys(d.pending.fields).map(k=>[k,d.fields[k as keyof RecordFields]??'']))});
      if(JSON.stringify(displayed.fields)!==JSON.stringify(d.pending.fields))throw Error();
    }
    return d;
  }
  read(s:RecordScope):Promise<RecordDraft|null>{return this.queue.run(async()=>{try{const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,raw);}catch{throw new ItemError('STORAGE_ERROR');}});}
  write(s:RecordScope,d:RecordDraft){const raw=JSON.stringify(d);return this.queue.run(async()=>{try{this.decode(s,raw);const key=this.key(s),oldRaw=await this.storage.getItem(key);if(oldRaw!==null){const old=this.decode(s,oldRaw);if(old.pending&&JSON.stringify(old)!==raw)throw new ItemError('OPERATION_PENDING');}await this.storage.setItem(key,raw);}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
  // These checks coordinate editors in this runtime only, not independent processes.
  releasePending(s:RecordScope,op:string){return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return null;const d=this.decode(s,raw);if(d.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
  // Compares and writes within this runtime; not a cross-process transaction.
  writeIfUnchanged(s:RecordScope,expected:RecordDraft|null,next:RecordDraft){let raw:string,base:string;try{raw=JSON.stringify(next);base=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{this.decode(s,raw);const key=this.key(s),oldRaw=await this.storage.getItem(key),old=oldRaw!==null?this.decode(s,oldRaw):null;if(JSON.stringify(old)===raw)return true;if(JSON.stringify(old)!==base||old?.pending)return false;await this.storage.setItem(key,raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  discardIfUnchanged(s:RecordScope,expected:RecordDraft){let base:string;try{base=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return false;const d=this.decode(s,raw);if(d.pending||JSON.stringify(d)!==base)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
  clear(s:RecordScope,operationKey?:string){return this.queue.run(async()=>{try{const key=this.key(s),raw=await this.storage.getItem(key);if(raw===null)return !operationKey;const existing=this.decode(s,raw);if(operationKey?existing.pending?.operation_key!==operationKey:!!existing.pending)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}

export class RecordDraftSession{
 private base:RecordDraft|null=null;private uncertain:RecordDraft|undefined;private ready=false;private identity='';private queue=new SerialQueue();
 constructor(private store:RecordDrafts){}
 private key(s:RecordScope){return JSON.stringify([s.actorId,s.businessId,s.kind,s.recordId]);}
 private check(s:RecordScope){if(!this.ready||this.identity!==this.key(s))throw new ItemError('STORAGE_ERROR');}
 async initialize(s:RecordScope){this.ready=false;const d=await this.store.read(s);this.base=d;this.uncertain=undefined;this.identity=this.key(s);this.ready=true;return d;}
 write(s:RecordScope,d:RecordDraft){const snapshot=JSON.parse(JSON.stringify(d)) as RecordDraft;return this.queue.run(async()=>{this.check(s);if(this.uncertain){const actual=await this.store.read(s);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}let ok:boolean;try{ok=await this.store.writeIfUnchanged(s,this.base,snapshot);}catch(e){this.uncertain=snapshot;throw e;}if(!ok)throw new ItemError('OPERATION_PENDING');this.base=snapshot;});}
 clear(s:RecordScope,op:string){return this.queue.run(async()=>{this.check(s);const ok=await this.store.clear(s,op);if(ok)this.base=null;return ok;});}
 releasePending(s:RecordScope,op:string){return this.queue.run(async()=>{this.check(s);const d=await this.store.releasePending(s,op);if(d)this.base=d;return d;});}
 discardIfUnchanged(s:RecordScope,d:RecordDraft){let snapshot:RecordDraft;try{snapshot=JSON.parse(JSON.stringify(d)) as RecordDraft;}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{this.check(s);const ok=await this.store.discardIfUnchanged(s,snapshot);if(ok)this.base=null;return ok;});}
}
