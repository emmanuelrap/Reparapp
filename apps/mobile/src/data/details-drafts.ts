import { ItemError,itemUuid } from '../domain/job-items';
import { normalizeDetails,type DetailsRequest } from '../domain/job-details';
import { SerialQueue,type KeyValueStorage } from './storage';
export type DetailsScope={actorId:string;businessId:string;jobId:string};
export type DetailsDraft={version:1;baseVersion:number;original:string|null;diagnosis:string;reason:string;pending:DetailsRequest|null};
// Coordinates instances in this JS runtime only, not independent processes.
const detailsDraftQueue=new SerialQueue();
export class DetailsDrafts {
 private queue=detailsDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:DetailsScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `details-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private decode(s:DetailsScope,value:unknown):DetailsDraft {
  const d=value as DetailsDraft;
  if(!d||d.version!==1||!Number.isInteger(d.baseVersion)||d.baseVersion<1||d.baseVersion>2147483646||d.original!==null&&(typeof d.original!=='string'||Array.from(d.original).length>4000)||typeof d.diagnosis!=='string'||Array.from(d.diagnosis).length>4000||typeof d.reason!=='string'||Array.from(d.reason).length>1000||d.pending===undefined)throw new ItemError('STORAGE_ERROR');
  if(d.pending!==null){const p=normalizeDetails(d.pending);if(p.business_id!==s.businessId||p.job_id!==s.jobId||p.expected_version!==d.baseVersion||Object.keys(p.changes).length!==1||!Object.hasOwn(p.changes,'diagnosis')||p.changes.diagnosis!==(d.diagnosis.trim()||null)||p.reason!==(d.reason.trim()||null))throw new ItemError('STORAGE_ERROR');return {...d,pending:p};}return d;
 }
 private async load(s:DetailsScope){const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,JSON.parse(raw));}
 read(s:DetailsScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:DetailsScope,d:DetailsDraft){let raw:string;try{raw=JSON.stringify(this.decode(s,d));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const old=await this.load(s);if(old?.pending&&JSON.stringify(old.pending)!==JSON.stringify(JSON.parse(raw).pending))throw Error();await this.storage.setItem(this.key(s),raw);}catch{throw new ItemError('STORAGE_ERROR');}});}
 // The compare and write are atomic only between instances in this JS runtime.
 writeIfUnchanged(s:DetailsScope,expected:DetailsDraft|null,next:DetailsDraft){let raw:string,base:string;try{raw=JSON.stringify(this.decode(s,next));base=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const old=await this.load(s);if(JSON.stringify(old)===raw)return true;if(JSON.stringify(old)!==base||old?.pending)return false;await this.storage.setItem(this.key(s),raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 releasePending(s:DetailsScope,op:string){return this.release(s,op);}
 replaceIfUnchanged(s:DetailsScope,expected:DetailsDraft,next:DetailsDraft){let raw:string,base:string;try{raw=JSON.stringify(this.decode(s,next));base=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const old=await this.load(s),value=this.decode(s,JSON.parse(raw));if(!old||old.pending||value.pending||JSON.stringify(old)!==base)return false;await this.storage.setItem(this.key(s),raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 release(s:DetailsScope,op:string){return this.queue.run(async()=>{try{const d=await this.load(s);if(d?.pending?.operation_key!==op)return null;const next={...d,pending:null};await this.storage.setItem(this.key(s),JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Explicit discard applies only to the exact capture the user reviewed, within this runtime.
 discardIfUnchanged(s:DetailsScope,expected:DetailsDraft){const snapshot=JSON.stringify(expected);return this.queue.run(async()=>{try{const d=await this.load(s);if(!d||d.pending||JSON.stringify(d)!==snapshot)return false;await this.storage.removeItem(this.key(s));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:DetailsScope,op?:string){return this.queue.run(async()=>{try{const d=await this.load(s);if(op&&d?.pending?.operation_key!==op)return false;if(!op&&d?.pending)throw Error();if(d)await this.storage.removeItem(this.key(s));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
