import {ItemError,itemUuid} from '../domain/job-items';
import {customerSummary,type MessageTemplate,messageTemplates} from '../domain/customer-message';
import type {WorkshopReader} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
export type MessageScope={actorId:string;businessId:string;jobId:string};
export type MessageSelection={kind:'media';id:string}|{kind:'summary';page:number};
export type MessageArtifact={name:string;mime:string;media_id:string|null;page:number|null;total_pages:number|null;content_text:string|null};
export type MessageDraft={phone:string;text:string;template:MessageTemplate;includeSummary:boolean;fileSelection?:MessageSelection|null;lastAttempt:null|{at:string;phone:string;text:string;channel:'whatsapp'|'share'|'file';outcome:'prepared'|'opened'|'unconfirmed'|'cancelled'|'failed'|'downloaded';file?:MessageArtifact}};
// Serializes draft storage operations only within the current JS runtime.
const messageDraftQueue=new SerialQueue();
export class MessageDrafts {
 private queue=messageDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `customer-message-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private valid(d:unknown):MessageDraft{
  const r=d as MessageDraft;
  if(!r||typeof r.phone!=='string'||Array.from(r.phone).length>40||typeof r.text!=='string'||Array.from(r.text).length>4000||!Object.hasOwn(messageTemplates,r.template)||typeof r.includeSummary!=='boolean'||r.lastAttempt!==null&&(!r.lastAttempt||typeof r.lastAttempt.text!=='string'||r.lastAttempt.text.length>400000||typeof r.lastAttempt.phone!=='string'||Array.from(r.lastAttempt.phone).length>40||!Number.isFinite(Date.parse(r.lastAttempt.at))||!['whatsapp','share','file'].includes(r.lastAttempt.channel)||!['prepared','opened','unconfirmed','cancelled','failed','downloaded'].includes(r.lastAttempt.outcome)))throw new ItemError('STORAGE_ERROR');
  const selection=r.fileSelection;if(selection!==undefined&&selection!==null&&(selection.kind==='media'?!itemUuid(selection.id):selection.kind!=='summary'||!Number.isInteger(selection.page)||selection.page<0||selection.page>999))throw new ItemError('STORAGE_ERROR');
  const file=r.lastAttempt?.file;if(file&&(!['avance.jpg','avance.mp4','resumen.png'].includes(file.name)||!['image/jpeg','video/mp4','image/png'].includes(file.mime)||file.media_id!==null&&!itemUuid(file.media_id)||file.content_text!==null&&(typeof file.content_text!=='string'||file.content_text.length>10000)||file.page!==null&&(!Number.isInteger(file.page)||file.page<0)||file.total_pages!==null&&(!Number.isInteger(file.total_pages)||file.total_pages<1)))throw new ItemError('STORAGE_ERROR');
  if(file){
   if(Object.keys(file).some(k=>!['name','mime','media_id','page','total_pages','content_text'].includes(k)))throw new ItemError('STORAGE_ERROR');
   if(file.media_id===null){if(file.name!=='resumen.png'||file.mime!=='image/png'||file.page===null||file.total_pages===null||file.page>=file.total_pages||typeof file.content_text!=='string')throw new ItemError('STORAGE_ERROR');}
   else if(file.page!==null||file.total_pages!==null||file.content_text!==null||!(file.name==='avance.jpg'&&file.mime==='image/jpeg'||file.name==='avance.mp4'&&file.mime==='video/mp4'))throw new ItemError('STORAGE_ERROR');
  }
  if(r.lastAttempt?.channel==='file'&&!file)throw new ItemError('STORAGE_ERROR');
  return {phone:r.phone,text:r.text,template:r.template,includeSummary:r.includeSummary,lastAttempt:r.lastAttempt,...(selection!==undefined?{fileSelection:selection}:{})};
 }
 read(s:MessageScope){return this.queue.run(async()=>{try{const v=await this.storage.getItem(this.key(s));return v===null?null:this.valid(JSON.parse(v));}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:MessageScope,d:MessageDraft){let v:string;try{v=JSON.stringify(this.valid(d));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{await this.storage.setItem(this.key(s),v);}catch{throw new ItemError('STORAGE_ERROR');}});}
 // Compare and replace within this runtime; storage has no cross-process CAS.
 replaceIfUnchanged(s:MessageScope,expected:MessageDraft|null,next:MessageDraft){let raw:string,base:string;try{raw=JSON.stringify(this.valid(next));base=expected===null?'null':JSON.stringify(this.valid(expected));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{
  try{const previous=await this.storage.getItem(this.key(s));const current=previous===null?null:this.valid(JSON.parse(previous));const currentRaw=JSON.stringify(current);if(currentRaw===raw)return true;if(currentRaw!==base)return false;await this.storage.setItem(this.key(s),raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}
 });}
 clear(s:MessageScope){return this.queue.run(async()=>{try{await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
}
// One editor keeps its last confirmed base; ordinary reads do not silently rebase it.
export class MessageDraftSession extends MessageDrafts {
 private base:MessageDraft|null=null;private uncertain:MessageDraft|undefined;private ready=false;private identity:string|null=null;private generation=0;private sessionQueue=new SerialQueue();
 private sessionKey(s:MessageScope){return JSON.stringify([s.actorId,s.businessId,s.jobId]);}
 async initialize(s:MessageScope){const generation=++this.generation;this.ready=false;this.identity=null;const value=await super.read(s);if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');this.base=value;this.uncertain=undefined;this.identity=this.sessionKey(s);this.ready=true;return value;}
 override write(s:MessageScope,d:MessageDraft){let snapshot:MessageDraft;try{snapshot=JSON.parse(JSON.stringify(d));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.sessionQueue.run(async()=>{
  if(!this.ready||this.identity!==this.sessionKey(s))throw new ItemError('STORAGE_ERROR');
  if(this.uncertain){const actual=await super.read(s);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}
  let replaced:boolean;try{replaced=await super.replaceIfUnchanged(s,this.base,snapshot);}catch(e){this.uncertain=snapshot;throw e;}
  if(!replaced)throw new ItemError('CAPTURE_CHANGED');
  this.base=snapshot;
 });}
 override replaceIfUnchanged(s:MessageScope,expected:MessageDraft|null,next:MessageDraft){let base:MessageDraft|null,snapshot:MessageDraft;try{base=JSON.parse(JSON.stringify(expected));snapshot=JSON.parse(JSON.stringify(next));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.sessionQueue.run(async()=>{
  if(!this.ready||this.identity!==this.sessionKey(s))throw new ItemError('STORAGE_ERROR');
  let replaced:boolean;try{replaced=await super.replaceIfUnchanged(s,base,snapshot);}catch(e){this.uncertain=snapshot;throw e;}if(replaced){this.base=snapshot;this.uncertain=undefined;}return replaced;
 });}
}
export async function attemptMessageShare(drafts:MessageDrafts,scope:MessageScope,draft:MessageDraft,text:string,channel:'whatsapp'|'share'|'file',effect:()=>Promise<'opened'|'unconfirmed'|'cancelled'|'downloaded'>,now=()=>new Date().toISOString(),file?:MessageArtifact){
 const prepared:MessageDraft={...draft,lastAttempt:{at:now(),phone:channel==='file'?'':draft.phone,text,channel,outcome:'prepared',...(file?{file}:{})}};
 await drafts.write(scope,prepared); // No external effect if persistence fails.
 try{
  const outcome=await effect();
  const next={...prepared,lastAttempt:{...prepared.lastAttempt!,outcome}};
  await drafts.write(scope,next);return next;
 }catch(e){
  try{await drafts.write(scope,{...prepared,lastAttempt:{...prepared.lastAttempt!,outcome:'unconfirmed'}});}catch{/* Existing prepared snapshot is sufficient for recovery. */}
  throw e;
 }
}
// Every commercial mutation advances jobs.version. Bracket the reads to reject mixed snapshots.
// Ficha edits advance their own version, checked separately; no remote writes happen here.
export async function readCustomerSummary(reader:Pick<WorkshopReader,'detail'|'jobItems'|'payments'|'followup'>,s:MessageScope,workshop:string,signal:AbortSignal){
 if(signal.aborted)throw new ItemError('REMOTE_ERROR');
 const before=await reader.detail(s.actorId,s.businessId,s.jobId,signal);
 if(signal.aborted)throw new ItemError('REMOTE_ERROR');
 const [items,payments,followup]=await Promise.all([reader.jobItems(s.actorId,s.businessId,s.jobId,signal),reader.payments(s.actorId,s.businessId,s.jobId,signal),reader.followup(s.actorId,s.businessId,s.jobId,signal)]);
 if(signal.aborted)throw new ItemError('REMOTE_ERROR');
 const after=await reader.detail(s.actorId,s.businessId,s.jobId,signal);
 if(signal.aborted)throw new ItemError('REMOTE_ERROR');
 if(before.job.version!==after.job.version||before.customer.id!==after.customer.id||before.customer.version!==after.customer.version||before.vehicle.id!==after.vehicle.id||before.vehicle.version!==after.vehicle.version)throw new ItemError('SUMMARY_CHANGED');
 if(followup.job_version!==after.job.version||followup.status!==after.job.status)throw new ItemError('SUMMARY_CHANGED');
 return {detail:after,followup,text:customerSummary(workshop,after,items,payments,followup)};
}
