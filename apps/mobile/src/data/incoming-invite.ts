import {ItemError,itemUuid} from '../domain/job-items';import {inviteBaseUrl,inviteToken,type WorkerInvite,type TeamMember} from '../domain/worker-team';import {SerialQueue,type KeyValueStorage} from './storage';
export type InviteAcceptance={token:string;operation_key:string;name:string;username:string|null};
export type AcceptanceDraft={schema_version:1;name:string;username:string;pending:{request:InviteAcceptance;inviteId:string;businessId:string}|null;confirmed:{token:string;inviteId:string;businessId:string}|null};
export function workerInviteInput(input:string){
 const value=input.trim();if(inviteToken(value as unknown))return value;
 try{const url=new URL(value);if(value.length>2200||url.username||url.password)throw Error();inviteBaseUrl(url.origin+url.pathname);if(url.search||!/^#worker-invite=[0-9a-f]{64}$/.test(url.hash))throw Error();return url.hash.slice('#worker-invite='.length);}catch{throw new ItemError('VALIDATION_ERROR','invite');}
}
// Coordinates instances within this runtime only, not independent processes.
const incomingInviteQueue=new SerialQueue();
export class IncomingInvites{
 private queue=incomingInviteQueue;constructor(private storage:KeyValueStorage){}
 private key='worker-incoming-v1';
 private async load(){try{const value=await this.storage.getItem(this.key);if(value===null)return null;const r=JSON.parse(value);if(!r||Object.keys(r).length!==2||r.schema_version!==1||!inviteToken(r.token))throw Error();return r.token as string;}catch{throw new ItemError('STORAGE_ERROR');}}
 read(){return this.queue.run(()=>this.load());}
 capture(input:string){return this.queue.run(async()=>{const token=workerInviteInput(input);try{await this.storage.setItem(this.key,JSON.stringify({schema_version:1,token}));}catch{throw new ItemError('STORAGE_ERROR');}return token;});}
 clear(expected?:string){return this.queue.run(async()=>{const current=await this.load();if(current===null||expected!==undefined&&current!==expected)return current;try{await this.storage.removeItem(this.key);}catch{throw new ItemError('STORAGE_ERROR');}return null;});}
}
function validPending(r:AcceptanceDraft['pending']){
 if(!r||Object.keys(r).length!==3||!itemUuid(r.inviteId)||!itemUuid(r.businessId)||!r.request||Object.keys(r.request).length!==4||!inviteToken(r.request.token)||!itemUuid(r.request.operation_key)||typeof r.request.name!=='string'||r.request.name!==r.request.name.trim()||!r.request.name||Array.from(r.request.name).length>200||r.request.username!==null&&(typeof r.request.username!=='string'||!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(r.request.username)))throw new ItemError('STORAGE_ERROR');
}
// Coordinates instances within this runtime only, not independent processes.
const acceptanceDraftQueue=new SerialQueue();
export class AcceptanceDrafts{
 private queue=acceptanceDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(actor:string){if(!itemUuid(actor))throw new ItemError('STORAGE_ERROR');return `worker-accept-v1:${actor}`;}
 private valid(d:unknown):AcceptanceDraft{
  const r=d as AcceptanceDraft;if(!r||Object.keys(r).length!==5||r.schema_version!==1||typeof r.name!=='string'||Array.from(r.name).length>200||typeof r.username!=='string'||r.username.length>40)throw new ItemError('STORAGE_ERROR');
  if(r.pending!==null){validPending(r.pending);if(r.pending.request.name!==r.name||r.pending.request.username!==(r.username||null)||r.confirmed!==null)throw new ItemError('STORAGE_ERROR');}
  if(r.confirmed!==null&&(!r.confirmed||Object.keys(r.confirmed).length!==3||!inviteToken(r.confirmed.token)||!itemUuid(r.confirmed.inviteId)||!itemUuid(r.confirmed.businessId)))throw new ItemError('STORAGE_ERROR');return r;
 }
 private async load(actor:string){try{const raw=await this.storage.getItem(this.key(actor));return raw!==null?this.valid(JSON.parse(raw)):{schema_version:1 as const,name:'',username:'',pending:null,confirmed:null};}catch{throw new ItemError('STORAGE_ERROR');}}
 read(actor:string){return this.queue.run(()=>this.load(actor));}
 write(actor:string,draft:AcceptanceDraft){return this.queue.run(async()=>{const d=this.valid(draft),old=await this.load(actor);if(old.pending&&JSON.stringify(old)!==JSON.stringify(d))throw new ItemError('OPERATION_PENDING');try{await this.storage.setItem(this.key(actor),JSON.stringify(d));}catch{throw new ItemError('STORAGE_ERROR');}});}
 confirm(actor:string,key:string,result:{invite:WorkerInvite;member:TeamMember}){return this.queue.run(async()=>{
  const d=await this.load(actor),p=d.pending;if(!p||p.request.operation_key!==key)throw new ItemError('OPERATION_PENDING');
  if(result.invite.id!==p.inviteId||result.invite.business_id!==p.businessId||result.invite.accepted_by!==actor||result.invite.state!=='accepted'||result.member.business_id!==p.businessId||result.member.user_id!==actor||result.member.role!=='operator'||!result.member.is_active)throw new ItemError('INVALID_DATA');
  const next={...d,pending:null,confirmed:{token:p.request.token,inviteId:p.inviteId,businessId:p.businessId}};try{await this.storage.setItem(this.key(actor),JSON.stringify(this.valid(next)));}catch{throw new ItemError('STORAGE_ERROR');}return next;
 });}
 release(actor:string,key:string){return this.queue.run(async()=>{const d=await this.load(actor);if(d.pending&&d.pending.request.operation_key!==key)throw new ItemError('OPERATION_PENDING');const next={...d,pending:null};try{await this.storage.setItem(this.key(actor),JSON.stringify(next));}catch{throw new ItemError('STORAGE_ERROR');}return next;});}
}
