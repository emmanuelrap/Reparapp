import {ItemError,itemUuid} from '../domain/job-items';
import {decodeMessageEntry,normalizePreparation,type MessagePreparation,type MessageHistoryEntry,type MessageOutcome} from '../domain/message-history';
import type {MessageHistoryService} from './message-history';
import type {MessageScope} from './customer-message';
import {SerialQueue,type KeyValueStorage} from './storage';
import type {MessageAuthorityLease} from './message-authority';
export type DispatchOutcome=Exclude<MessageOutcome,'prepared'>;
export type MessageDispatch={request:MessagePreparation;entry:MessageHistoryEntry|null;phase:'preparing'|'armed'|'observed';outcome:DispatchOutcome|null;synced:boolean;recoveryOnly?:true};
function sameSnapshot(entry:Pick<MessageHistoryEntry,'phone'|'channel'|'content_text'|'artifact'>,request:MessagePreparation){return entry.phone===request.phone&&entry.channel===request.channel&&entry.content_text===request.content_text&&(entry.artifact===null?request.artifact===null:request.artifact!==null&&(['name','mime','media_id','page','total_pages','content_text'] as const).every(k=>entry.artifact![k]===request.artifact![k]));}
function sameRequest(a:MessagePreparation,b:MessagePreparation){return a.business_id===b.business_id&&a.job_id===b.job_id&&a.operation_key===b.operation_key&&sameSnapshot(a,b);}
function sameDispatch(a:MessageDispatch,b:MessageDispatch){return sameRequest(a.request,b.request)&&a.phase===b.phase&&a.outcome===b.outcome&&a.synced===b.synced&&a.recoveryOnly===b.recoveryOnly&&(a.entry===null?b.entry===null:b.entry!==null&&(['id','business_id','job_id','actor_user_id','created_at','channel','phone','outcome','outcome_at','content_text'] as const).every(key=>a.entry![key]===b.entry![key])&&sameSnapshot(a.entry,b.request));}
// Stores in this JS runtime serialize per capture; independent processes remain uncoordinated.
const messageDispatchQueues=new Map<string,{queue:SerialQueue;pending:number}>();
function withMessageQueue<T>(key:string,work:()=>Promise<T>){let entry=messageDispatchQueues.get(key);if(!entry){entry={queue:new SerialQueue(),pending:0};messageDispatchQueues.set(key,entry);}const active=entry;active.pending++;return active.queue.run(work).finally(()=>{active.pending--;if(active.pending===0&&messageDispatchQueues.get(key)===active)messageDispatchQueues.delete(key);});}
export class MessageDispatchStore{
 constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `message-dispatch-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private valid(s:MessageScope,input:unknown):MessageDispatch{
  const v=input as MessageDispatch;try{
   if(!v||Object.keys(v).some(k=>!['request','entry','phase','outcome','synced','recoveryOnly'].includes(k))||!['preparing','armed','observed'].includes(v.phase)||typeof v.synced!=='boolean'||v.recoveryOnly!==undefined&&(v.recoveryOnly!==true||v.phase!=='observed'||v.outcome!=='unconfirmed'))throw Error();
   const request=normalizePreparation(v.request);if(request.business_id!==s.businessId||request.job_id!==s.jobId)throw Error();
   const entry=v.entry===null?null:decodeMessageEntry(v.entry,s.businessId,s.jobId,true);
   if(entry&&(entry.actor_user_id!==s.actorId||!sameSnapshot(entry,request)))throw Error();
   if(v.phase==='preparing'?(entry!==null||v.outcome!==null||v.synced):!entry)throw Error();
   if(v.phase==='armed'&&(entry?.outcome!=='prepared'||v.outcome!==null||v.synced))throw Error();
   if(v.phase==='observed'&&(!['opened','unconfirmed','cancelled','downloaded','failed'].includes(v.outcome??'')||v.synced&&entry?.outcome!==v.outcome||!v.synced&&entry?.outcome!=='prepared'||v.outcome==='opened'&&request.channel!=='whatsapp'||v.outcome==='downloaded'&&request.channel!=='file'))throw Error();
   return {request,entry,phase:v.phase,outcome:v.outcome,synced:v.synced,...(v.recoveryOnly?{recoveryOnly:true as const}:{})};
  }catch{throw new ItemError('STORAGE_ERROR');}
 }
 private decode(s:MessageScope,raw:string){const wire=JSON.parse(raw);
  if(wire.schema_version===1){const {schema_version,...value}=wire;return this.valid(s,{...value,entry:value.entry===null?null:{...value.entry,content_text:value.request.content_text,artifact:value.request.artifact}});}
  return this.valid(s,wire);
 }
 private encode(s:MessageScope,value:MessageDispatch){const valid=this.valid(s,value);const entry=valid.entry?Object.fromEntries(Object.entries(valid.entry).filter(([k])=>k!=='content_text'&&k!=='artifact')):null;return JSON.stringify({...valid,entry,schema_version:1});}
 read(s:MessageScope){return withMessageQueue(this.key(s),async()=>{try{
  const raw=await this.storage.getItem(this.key(s));return raw===null?null:this.decode(s,raw);
 }catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:MessageScope,value:MessageDispatch){
  // Store the exact content once; entry identity/result metadata refers to that checked snapshot.
  const raw=this.encode(s,value);return withMessageQueue(this.key(s),async()=>{try{await this.storage.setItem(this.key(s),raw);}catch{throw new ItemError('STORAGE_ERROR');}});
 }
 replaceIfUnchanged(s:MessageScope,expected:MessageDispatch|null,next:MessageDispatch,stillCurrent:()=>boolean=()=>true){const base=expected===null?null:this.decode(s,this.encode(s,expected)),raw=this.encode(s,next);return withMessageQueue(this.key(s),async()=>{try{const key=this.key(s),old=await this.storage.getItem(key);if(!stillCurrent()||(old===null?base!==null:base===null||!sameDispatch(this.decode(s,old),base)))return false;await this.storage.setItem(key,raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
// Permission to open is memory-only. A restored armed snapshot is ambiguous, never replayable.
// The immutable armed snapshot is durable before the human click, so no asynchronous step
// precedes the effect at that click (Web Share requires transient user activation).
// Preparation ownership is scoped to one JS runtime; external opening remains synchronous.
const messagePreparations=new Set<string>();
const messageListeners=new Map<string,Set<(origin:MessageDispatchController)=>void>>();
export function subscribeMessageDispatch(scope:MessageScope,listener:(origin:MessageDispatchController)=>void){
 const key=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);let listeners=messageListeners.get(key);if(!listeners){listeners=new Set();messageListeners.set(key,listeners);}listeners.add(listener);
 return ()=>{listeners!.delete(listener);if(!listeners!.size&&messageListeners.get(key)===listeners)messageListeners.delete(key);};
}
function notifyMessageDispatch(key:string,origin:MessageDispatchController){for(const listener of messageListeners.get(key)??[]){try{listener(origin);}catch{/* A UI subscriber must not change the operation result. */}}}
// Only the controller that armed the current snapshot may use its transient permission.
const messageOpenOwners=new Map<string,MessageDispatchController>();
export class MessageDispatchController{
 current:MessageDispatch|null=null;private permission:string|null=null;private busy=false;private generation=0;private authority:MessageAuthorityLease|null=null;
 constructor(private store:MessageDispatchStore,private service:Pick<MessageHistoryService,'prepare'|'outcome'> & Partial<Pick<MessageHistoryService,'detail'>>,private scope:MessageScope,private acquireAuthority:(()=>Promise<MessageAuthorityLease>)|null){}
 private get scopeKey(){return JSON.stringify([this.scope.actorId,this.scope.businessId,this.scope.jobId]);}
 get canOpen(){return this.current?.phase==='armed'&&this.permission===this.current.entry?.id&&!this.busy&&!messagePreparations.has(this.scopeKey)&&messageOpenOwners.get(this.scopeKey)===this;}
 invalidate(){this.permission=null;this.generation++;if(messageOpenOwners.get(this.scopeKey)===this)messageOpenOwners.delete(this.scopeKey);if(!this.busy)this.releaseAuthority();}
 private releaseAuthority(){this.authority?.release();this.authority=null;}
 // Runtime guard also covers older callers compiled before the explicit policy was required.
 private async ensureAuthority(){if(this.acquireAuthority===undefined)throw new ItemError('AUTHORITY_UNAVAILABLE');if(this.acquireAuthority&&!this.authority)this.authority=await this.acquireAuthority();}
 private lockScope(){if(messagePreparations.has(this.scopeKey))throw new ItemError('OPERATION_PENDING');messagePreparations.add(this.scopeKey);}
 private unlockScope(){messagePreparations.delete(this.scopeKey);}
 private syncConflict(stored:MessageDispatch|null):never{if(this.current?.phase==='observed'&&!this.current.synced&&(!this.current.recoveryOnly||!stored||!sameRequest(stored.request,this.current.request)||stored.entry?.id!==this.current.entry?.id))throw new ItemError('LOCAL_RESULT_CONFLICT');this.current=stored;throw new ItemError('OPERATION_PENDING');}
 async restore(){this.enter();this.invalidate();this.releaseAuthority();const generation=this.generation;try{const previous=this.current;if(previous?.phase==='observed'&&!previous.synced)return previous;const stored=await this.store.read(this.scope);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');if(previous&&(previous.phase==='preparing'||previous.phase==='armed')&&(stored===null||!sameRequest(previous.request,stored.request)||previous.phase==='armed'&&(stored.phase==='preparing'||stored.entry?.id!==previous.entry?.id)))return previous;this.current=stored;return stored;}finally{this.busy=false;}}
 private enter(){if(this.busy)throw new ItemError('OPERATION_PENDING');this.busy=true;}
 async prepare(input?:MessagePreparation){
  const requested=input===undefined?undefined:normalizePreparation(input);
  this.enter();const generation=this.generation;const scopeKey=JSON.stringify([this.scope.actorId,this.scope.businessId,this.scope.jobId]);
  if(messagePreparations.has(scopeKey)){this.busy=false;throw new ItemError('OPERATION_PENDING');}
  messagePreparations.add(scopeKey);try{
   await this.ensureAuthority();
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   const stored=await this.store.read(this.scope);
   if(stored&&this.current&&(this.current.phase==='preparing'||this.current.phase==='armed')&&!sameRequest(stored.request,this.current.request)){this.invalidate();throw new ItemError('LOCAL_INTENT_CONFLICT');}
   if(stored&&(stored.phase==='preparing'||stored.phase==='armed'||stored.phase==='observed'&&!stored.synced)&&
     (!this.current||stored.phase!==this.current.phase||!sameRequest(stored.request,this.current.request))){this.current=stored;this.permission=null;throw new ItemError('OPERATION_PENDING');}
   if(this.current?.phase==='armed'||this.current?.phase==='observed'&&!this.current.synced)throw new ItemError('OPERATION_PENDING');
   let pending=this.current?.phase==='preparing'?this.current:null;
   if(pending&&!stored)throw new ItemError('INTENT_MISSING');
   if(pending&&stored&&(stored.phase!=='preparing'||!sameRequest(stored.request,pending.request))){if(!sameRequest(stored.request,pending.request))throw new ItemError('LOCAL_INTENT_CONFLICT');this.current=stored;throw new ItemError('OPERATION_PENDING');}
   if(!pending){if(!requested)throw new ItemError('VALIDATION_ERROR');pending={request:requested,entry:null,phase:'preparing',outcome:null,synced:false};const inserted=await this.store.replaceIfUnchanged(this.scope,stored,pending,()=>generation===this.generation);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');if(!inserted){this.current=await this.store.read(this.scope);throw new ItemError('OPERATION_PENDING');}this.current=pending;}
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   const {replayed,...entry}=await this.service.prepare(this.scope,pending.request);
   const next:MessageDispatch=entry.outcome==='prepared'?{...pending,entry,phase:'armed'}:{...pending,entry,phase:'observed',outcome:entry.outcome,synced:true};
   const replaced=await this.store.replaceIfUnchanged(this.scope,pending,next);if(!replaced){this.current=next;this.permission=null;throw new ItemError('LOCAL_INTENT_CONFLICT');}this.current=next;this.permission=next.phase==='armed'&&replayed===false&&generation===this.generation?entry.id:null;if(this.permission)messageOpenOwners.set(scopeKey,this);return next;
  }finally{if(!this.permission)this.releaseAuthority();messagePreparations.delete(scopeKey);this.busy=false;notifyMessageDispatch(scopeKey,this);}
 }
 async open(effect:()=>Promise<DispatchOutcome>){
  if(!this.canOpen)throw new ItemError('OPERATION_PENDING');this.enter();try{this.lockScope();}catch(e){this.busy=false;throw e;}this.permission=null;messageOpenOwners.delete(this.scopeKey);
  const before=this.current!;
  let outcome:DispatchOutcome='unconfirmed';
  try{
   // Invoke synchronously inside the click; cancellation/error never triggers another effect.
   try{outcome=await effect();}catch{outcome='unconfirmed';}
   const next:MessageDispatch={...before,phase:'observed',outcome,synced:false};
   this.current=next;let replaced:boolean;try{replaced=await this.store.replaceIfUnchanged(this.scope,before,next);}catch{throw new ItemError('LOCAL_RESULT_STORAGE_ERROR');}if(!replaced)throw new ItemError('LOCAL_RESULT_CONFLICT');return await this.syncInternal(next);
  }finally{this.releaseAuthority();this.unlockScope();this.busy=false;notifyMessageDispatch(this.scopeKey,this);}
 }
 async resolveWithoutOpening(){
  if(this.current?.phase!=='armed')throw new ItemError('OPERATION_PENDING');const outcome=this.canOpen?'cancelled':'unconfirmed',generation=this.generation;
  this.enter();try{this.lockScope();}catch(e){this.busy=false;throw e;}this.permission=null;try{await this.ensureAuthority();if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');messageOpenOwners.delete(this.scopeKey);const stored=await this.store.read(this.scope);if(!stored)throw new ItemError('INTENT_MISSING');if(!sameRequest(stored.request,this.current.request)||stored.entry?.id!==this.current.entry?.id)throw new ItemError('LOCAL_INTENT_CONFLICT');if(stored.phase!=='armed'){this.current=stored;throw new ItemError('OPERATION_PENDING');}if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   // A recovered preparation may have been resolved in another context. This path
   // never invokes an external effect, so a matching recorded outcome can be adopted.
   if(outcome==='unconfirmed'&&this.service.detail){const confirmed=await this.reconcileRecovered(stored,generation);if(confirmed)return confirmed;}
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   const next:MessageDispatch={...stored,phase:'observed',outcome,synced:false,...(outcome==='unconfirmed'?{recoveryOnly:true}:{})};this.current=next;const replaced=await this.store.replaceIfUnchanged(this.scope,stored,next,()=>generation===this.generation);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');if(!replaced){this.current=stored;const current=await this.store.read(this.scope);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');if(!current||!sameRequest(current.request,stored.request)||current.entry?.id!==stored.entry?.id){this.current=stored;throw new ItemError('LOCAL_INTENT_CONFLICT');}this.current=current;throw new ItemError('OPERATION_PENDING');}
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   try{return await this.syncInternal(next);}catch(e){
    // Another device can record an outcome after the read. Only this no-effect
    // recovery path may adopt it; a real local opening remains independently uncertain.
    if(outcome==='unconfirmed'&&this.service.detail&&e instanceof ItemError&&e.code==='IDEMPOTENCY_CONFLICT'){const confirmed=await this.reconcileRecovered(next,generation);if(confirmed)return confirmed;}
    throw e;
   }
  }finally{this.releaseAuthority();this.unlockScope();this.busy=false;notifyMessageDispatch(this.scopeKey,this);}
 }
 private async reconcileRecovered(value:MessageDispatch,generation:number):Promise<MessageDispatch|null>{
  const entry=await this.service.detail!(this.scope,value.entry!.id);
  if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
  if(entry.id!==value.entry!.id||entry.actor_user_id!==this.scope.actorId||entry.business_id!==this.scope.businessId||entry.job_id!==this.scope.jobId||!sameSnapshot(entry,value.request))throw new ItemError('INVALID_DATA');
  if(entry.outcome==='prepared')return null;
  const {recoveryOnly:_,...base}=value;
  const next:MessageDispatch={...base,entry,phase:'observed',outcome:entry.outcome,synced:true};const replaced=await this.store.replaceIfUnchanged(this.scope,value,next,()=>generation===this.generation);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');if(!replaced){this.current=next;throw new ItemError('LOCAL_CONFIRMED_CONFLICT');}this.current=next;return next;
 }
 async sync(){
  const generation=this.generation;
  this.enter();try{this.lockScope();}catch(e){this.busy=false;throw e;}
  try{
   await this.ensureAuthority();
   if(this.current?.phase!=='observed'||generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   const stored=await this.store.read(this.scope);
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   if(stored?.phase==='observed'&&stored.synced&&stored.entry?.id===this.current.entry?.id&&sameRequest(stored.request,this.current.request)&&stored.outcome===this.current.outcome){this.current=stored;return stored;}
   if(stored&&(stored.entry?.id!==this.current.entry?.id||!sameRequest(stored.request,this.current.request)||
     stored.phase==='observed'&&(stored.synced||stored.outcome!==this.current.outcome||stored.recoveryOnly!==this.current.recoveryOnly))){
    this.syncConflict(stored);
   }
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   const replaced=await this.store.replaceIfUnchanged(this.scope,stored,this.current,()=>generation===this.generation);
   if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');
   if(!replaced){const current=await this.store.read(this.scope);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');this.syncConflict(current);}
   try{return await this.syncInternal(this.current);}
   catch(e){
    if(this.current.recoveryOnly&&this.service.detail&&e instanceof ItemError&&e.code==='IDEMPOTENCY_CONFLICT'){
     const confirmed=await this.reconcileRecovered(this.current,generation);if(confirmed)return confirmed;
    }
    throw e;
   }
  }finally{this.releaseAuthority();this.unlockScope();this.busy=false;notifyMessageDispatch(this.scopeKey,this);}
 }
 private async syncInternal(value:MessageDispatch){
  if(value.synced)return value;const entry=await this.service.outcome(this.scope,value.entry!.id,value.outcome!);
  if(entry.id!==value.entry!.id||entry.actor_user_id!==this.scope.actorId||entry.business_id!==this.scope.businessId||entry.job_id!==this.scope.jobId||entry.outcome!==value.outcome||!sameSnapshot(entry,value.request))throw new ItemError('INVALID_DATA');
  const next={...value,entry,synced:true};let replaced:boolean;try{replaced=await this.store.replaceIfUnchanged(this.scope,value,next);}catch{throw new ItemError('OUTCOME_CONFIRMED_LOCAL_ERROR');}if(!replaced){this.current=next;throw new ItemError('LOCAL_CONFIRMED_CONFLICT');}this.current=next;return next;
 }
}
