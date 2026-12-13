import {ItemError,itemUuid} from '../domain/job-items';
import {SerialQueue,type KeyValueStorage} from './storage';
import type {AttentionScope} from './attention';
export type AttentionDraftScope=AttentionScope&{jobId:string};
export type AttentionDraft={title:string;date:string};
// A returning screen must wait for writes started by its previous instance.
const queue=new SerialQueue();
export class AttentionDrafts {
 constructor(private storage:KeyValueStorage){}
 private key(s:AttentionDraftScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `attention-draft-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private decode(raw:string):AttentionDraft{
  const d=JSON.parse(raw) as AttentionDraft;
  if(!d||Object.keys(d).sort().join(',')!=='date,title'||typeof d.title!=='string'||Array.from(d.title).length>200||typeof d.date!=='string'||d.date.length>40)throw new ItemError('STORAGE_ERROR');
  return {title:d.title,date:d.date};
 }
 private async load(key:string){const raw=await this.storage.getItem(key);return raw===null?null:this.decode(raw);}
 read(s:AttentionDraftScope){return queue.run(async()=>{try{return await this.load(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:AttentionDraftScope,d:AttentionDraft){const snapshot=JSON.stringify(d);return queue.run(async()=>{try{const value=this.decode(snapshot),key=this.key(s);await this.load(key);await this.storage.setItem(key,JSON.stringify(value));}catch{throw new ItemError('STORAGE_ERROR');}});}
 writeIfUnchanged(s:AttentionDraftScope,expected:AttentionDraft|null,d:AttentionDraft){const snapshot=JSON.stringify(d),base=JSON.stringify(expected);return queue.run(async()=>{try{const value=this.decode(snapshot),previous=base==='null'?null:this.decode(base),key=this.key(s),current=await this.load(key);if(JSON.stringify(current)!==JSON.stringify(previous))return false;await this.storage.setItem(key,JSON.stringify(value));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:AttentionDraftScope,expected:AttentionDraft){const snapshot=JSON.stringify(expected);return queue.run(async()=>{try{const value=this.decode(snapshot),key=this.key(s),current=await this.load(key);if(current&&(current.title!==value.title||current.date!==value.date))throw new ItemError('STORAGE_ERROR');if(current)await this.storage.removeItem(key);}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Only a matching confirmed creation can retire this capture, never done/snooze.
 confirmed(s:AttentionDraftScope,title:string,date:string){return queue.run(async()=>{try{const key=this.key(s),current=await this.load(key);if(current&&current.title.trim()===title&&current.date===date)await this.storage.removeItem(key);}catch{throw new ItemError('STORAGE_ERROR');}});}
}

// Tracks the last confirmed snapshot owned by one editor. Protection is runtime-local.
export class AttentionDraftSession {
 private base:AttentionDraft|null=null;private uncertain:AttentionDraft|undefined;private identity='';private generation=0;private ready=false;private queue=new SerialQueue();
 constructor(private store:AttentionDrafts){}
 private key(s:AttentionDraftScope){return JSON.stringify([s.actorId,s.businessId,s.jobId]);}
 private check(s:AttentionDraftScope,generation:number){if(generation!==this.generation||!this.ready||this.identity!==this.key(s))throw new ItemError('OPERATION_PENDING');}
 read(s:AttentionDraftScope){const generation=++this.generation,identity=this.key(s);this.ready=false;return this.queue.run(async()=>{const value=await this.store.read(s);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');this.base=value;this.uncertain=undefined;this.identity=identity;this.ready=true;return value;});}
 write(s:AttentionDraftScope,d:AttentionDraft){const snapshot=JSON.parse(JSON.stringify(d)) as AttentionDraft,generation=this.generation;return this.queue.run(async()=>{this.check(s,generation);if(this.uncertain){const actual=await this.store.read(s);this.check(s,generation);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}let saved:boolean;try{saved=await this.store.writeIfUnchanged(s,this.base,snapshot);}catch(e){if(generation===this.generation)this.uncertain=snapshot;throw e;}this.check(s,generation);if(!saved)throw new ItemError('OPERATION_PENDING');this.base=snapshot;});}
 clear(s:AttentionDraftScope,d:AttentionDraft){const snapshot=JSON.parse(JSON.stringify(d)) as AttentionDraft,generation=this.generation;return this.queue.run(async()=>{this.check(s,generation);await this.store.clear(s,snapshot);this.check(s,generation);this.base=null;this.uncertain=undefined;});}
 confirmed(s:AttentionDraftScope,title:string,date:string){const generation=this.generation;return this.queue.run(async()=>{this.check(s,generation);await this.store.confirmed(s,title,date);this.check(s,generation);if(this.base?.title.trim()===title&&this.base.date===date){this.base=null;this.uncertain=undefined;}});}
}
