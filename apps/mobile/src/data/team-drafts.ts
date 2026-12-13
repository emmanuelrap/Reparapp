import {ItemError,itemUuid} from '../domain/job-items';import {decodeWorkerInvite,decodeTeamMember,inviteBaseUrl,inviteToken,normalizeTeamRequest,type TeamScope,type TeamRequest,type TeamResult} from '../domain/worker-team';
import {SerialQueue,type KeyValueStorage} from './storage';
export type TeamDraft={schema_version:1;email:string;baseUrl:string;pending:TeamRequest|null;link:{id:string;token:string}|null};
const empty=():TeamDraft=>({schema_version:1,email:'',baseUrl:'',pending:null,link:null});
// Coordinates TeamDrafts instances within this runtime, not independent processes.
const teamDraftQueue=new SerialQueue();
export class TeamDrafts{
 private queue=teamDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:TeamScope){if(![s.actorId,s.businessId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `worker-team-v1:${s.actorId}:${s.businessId}`;}
 private valid(s:TeamScope,input:unknown):TeamDraft{
  const r=input as TeamDraft;if(!r||Object.keys(r).length!==5||r.schema_version!==1||typeof r.email!=='string'||r.email.length>254||typeof r.baseUrl!=='string'||r.baseUrl.length>2048)throw new ItemError('STORAGE_ERROR');
  if(r.pending!==null){r.pending=normalizeTeamRequest(r.pending);if(r.pending.business_id!==s.businessId)throw new ItemError('STORAGE_ERROR');if(r.pending.action==='invite'&&(r.pending.email!==r.email||inviteBaseUrl(r.baseUrl)!==r.baseUrl))throw new ItemError('STORAGE_ERROR');}
  if(r.link!==null&&(!r.link||Object.keys(r.link).length!==2||!itemUuid(r.link.id)||!inviteToken(r.link.token)))throw new ItemError('STORAGE_ERROR');return r;
 }
 private async load(s:TeamScope){try{const raw=await this.storage.getItem(this.key(s));return raw===null?empty():this.valid(s,JSON.parse(raw));}catch{throw new ItemError('STORAGE_ERROR');}}
 read(s:TeamScope){return this.queue.run(()=>this.load(s));}
 write(s:TeamScope,d:TeamDraft){const snapshot=JSON.stringify(d);return this.queue.run(async()=>{try{const valid=this.valid(s,JSON.parse(snapshot)),old=await this.load(s);if(old.pending&&(JSON.stringify(old.pending)!==JSON.stringify(valid.pending)||old.email!==valid.email||old.baseUrl!==valid.baseUrl))throw new ItemError('OPERATION_PENDING');await this.storage.setItem(this.key(s),JSON.stringify(valid));}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
 // Atomic with TeamDrafts instances in this runtime; not across processes.
 writeIfUnchanged(s:TeamScope,expected:TeamDraft,next:TeamDraft){let raw:string,base:string;try{raw=JSON.stringify(this.valid(s,JSON.parse(JSON.stringify(next))));base=JSON.stringify(this.valid(s,JSON.parse(JSON.stringify(expected))));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const old=await this.load(s);if(JSON.stringify(old)===raw)return true;if(JSON.stringify(old)!==base||old.pending)return false;await this.storage.setItem(this.key(s),raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 confirm(s:TeamScope,operationKey:string,result:TeamResult){return this.queue.run(async()=>{
  const d=await this.load(s);if(!d.pending||d.pending.operation_key!==operationKey)throw new ItemError('OPERATION_PENDING');
  const request=d.pending;
  if(request.action==='deactivate'){
   if(result.kind!=='member')throw new ItemError('INVALID_DATA');const entry=decodeTeamMember(result.entry,s.businessId);if(entry.id!==request.member_id||entry.role!=='operator'||entry.is_active||entry.version<request.expected_version||entry.version>request.expected_version+1)throw new ItemError('INVALID_DATA');
  }else{
   if(result.kind!=='invite')throw new ItemError('INVALID_DATA');const entry=decodeWorkerInvite(result.entry,s.businessId);
   if(request.action==='invite'?(entry.email!==request.email||entry.state!=='pending'||entry.version!==1):(entry.id!==request.invite_id||entry.state!=='revoked'||entry.version<request.expected_version||entry.version>request.expected_version+1))throw new ItemError('INVALID_DATA');
  }
  const link=d.pending.action==='invite'&&result.kind==='invite'?{id:result.entry.id,token:d.pending.token}:d.link;
  const next={...d,pending:null,link};try{await this.storage.setItem(this.key(s),JSON.stringify(this.valid(s,next)));}catch{throw new ItemError('STORAGE_ERROR');}return next;
 });}
 release(s:TeamScope,operationKey:string){return this.queue.run(async()=>{const d=await this.load(s);if(!d.pending)return d;if(d.pending.operation_key!==operationKey)throw new ItemError('OPERATION_PENDING');const next={...d,pending:null};try{await this.storage.setItem(this.key(s),JSON.stringify(next));}catch{throw new ItemError('STORAGE_ERROR');}return next;});}
}

// Each mounted screen tracks only its own confirmed base.
export class TeamDraftSession{
 private queue=new SerialQueue();private base:TeamDraft|null=null;private uncertain:TeamDraft|undefined;private identity='';
 constructor(private store:TeamDrafts){}
 private key(s:TeamScope){return JSON.stringify([s.actorId,s.businessId]);}
 private check(s:TeamScope){if(!this.base||this.identity!==this.key(s))throw new ItemError('STORAGE_ERROR');}
 initialize(s:TeamScope){return this.queue.run(async()=>{this.base=null;const d=await this.store.read(s);this.base=d;this.uncertain=undefined;this.identity=this.key(s);return d;});}
 write(s:TeamScope,d:TeamDraft){const snapshot=JSON.parse(JSON.stringify(d)) as TeamDraft;return this.queue.run(async()=>{this.check(s);if(this.uncertain){const actual=await this.store.read(s);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}let ok:boolean;try{ok=await this.store.writeIfUnchanged(s,this.base!,snapshot);}catch(e){this.uncertain=snapshot;throw e;}if(!ok)throw new ItemError('OPERATION_PENDING');this.base=snapshot;});}
 confirm(s:TeamScope,key:string,result:TeamResult){return this.queue.run(async()=>{this.check(s);const d=await this.store.confirm(s,key,result);this.base=d;return d;});}
 release(s:TeamScope,key:string){return this.queue.run(async()=>{this.check(s);const d=await this.store.release(s,key);this.base=d;return d;});}
}
