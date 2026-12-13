import {ItemError,itemUuid} from '../domain/job-items';
import {decodeSettings,normalizeSettings,normalizeSettingsFields,type SettingsFields,type SettingsRequest} from '../domain/business-settings';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
export type SettingsScope={actorId:string;businessId:string};
export class BusinessSettingsService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(s:SettingsScope,name:string,r:Record<string,unknown>,signal?:AbortSignal,mutation=false){
  if(![s.actorId,s.businessId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  let result;try{result=await this.port.rpc(name,r,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(await this.actor()!==s.actorId)throw new ItemError(mutation?'SESSION_CHANGED':'ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(result.error){const e=result.error;throw new ItemError(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return result.data;
 }
 async read(s:SettingsScope,signal?:AbortSignal){return decodeSettings(await this.call(s,'read_business_settings',{business_id:s.businessId},signal),s.businessId);}
 async write(s:SettingsScope,input:SettingsRequest){
  const r=normalizeSettings(input);if(r.business_id!==s.businessId)throw new ItemError('ACCESS_DENIED');
  const result=await this.call(s,'write_business_settings',r,undefined,true) as {ok:boolean;replayed:boolean;data:{entry:unknown;changed:boolean}};
  if(result?.ok!==true||typeof result.replayed!=='boolean'||typeof result.data?.changed!=='boolean')throw new ItemError('INVALID_DATA');
  const entry=decodeSettings(result.data.entry,s.businessId);if(entry.version!==r.expected_version+(result.data.changed?1:0)||JSON.stringify(entry.fields)!==JSON.stringify(r.fields))throw new ItemError('INVALID_DATA');return entry;
 }
}
export type SettingsDraft={expectedVersion:number;fields:SettingsFields;pending:SettingsRequest|null};
// Instances in one JS runtime share the queue; this is not a cross-process lock.
const settingsDraftQueue=new SerialQueue();
export class SettingsDrafts{
 private queue=settingsDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:SettingsScope){if(![s.actorId,s.businessId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `settings-v1:${s.actorId}:${s.businessId}`;}
 private validate(s:SettingsScope,input:unknown):SettingsDraft{
  const d=input as SettingsDraft;
  if(!d||!Number.isInteger(d.expectedVersion)||d.expectedVersion<0||d.expectedVersion>2147483646||!('pending' in d))throw new ItemError('STORAGE_ERROR');
  normalizeSettingsFields(d.fields,false);
  if(d.pending!==null){d.pending=normalizeSettings(d.pending);if(d.pending.business_id!==s.businessId||d.pending.expected_version!==d.expectedVersion||JSON.stringify(d.pending.fields)!==JSON.stringify(normalizeSettingsFields(d.fields)))throw new ItemError('STORAGE_ERROR');}
  return d;
 }
 read(s:SettingsScope):Promise<SettingsDraft|null>{return this.queue.run(async()=>{try{
  const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;return this.validate(s,JSON.parse(raw));
 }catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:SettingsScope,d:SettingsDraft){
  let raw:string;try{raw=JSON.stringify(d);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}
  return this.queue.run(async()=>{try{const snapshot=this.validate(s,JSON.parse(raw)),oldRaw=await this.storage.getItem(this.key(s)),old=oldRaw!==null?this.validate(s,JSON.parse(oldRaw)):null;if(old?.pending&&JSON.stringify(old.pending)!==JSON.stringify(snapshot.pending))throw new ItemError('OPERATION_PENDING');await this.storage.setItem(this.key(s),JSON.stringify(snapshot));}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});
 }
 // Compare and modify under the same runtime-local queue; not a cross-process lock.
 writeIfUnchanged(s:SettingsScope,expected:SettingsDraft|null,next:SettingsDraft){let raw:string;try{raw=JSON.stringify(this.validate(s,JSON.parse(JSON.stringify(next))));}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const oldRaw=await this.storage.getItem(this.key(s)),old=oldRaw!==null?this.validate(s,JSON.parse(oldRaw)):null;if(JSON.stringify(old)===raw)return true;if(JSON.stringify(old)!==JSON.stringify(expected)||old?.pending)return false;await this.storage.setItem(this.key(s),raw);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 releasePending(s:SettingsScope,op:string){return this.queue.run(async()=>{try{const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const old=this.validate(s,JSON.parse(raw));if(old.pending?.operation_key!==op)return null;const next={...old,pending:null};await this.storage.setItem(this.key(s),JSON.stringify(next));return next;}catch{throw new ItemError('STORAGE_ERROR');}});}
 discardIfUnchanged(s:SettingsScope,expected:SettingsDraft){let base:string;try{base=JSON.stringify(expected);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const raw=await this.storage.getItem(this.key(s));if(raw===null)return false;const old=this.validate(s,JSON.parse(raw));if(old.pending||JSON.stringify(old)!==base)return false;await this.storage.removeItem(this.key(s));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 replaceIfUnchanged(s:SettingsScope,expected:SettingsDraft,next:SettingsDraft){let base:string,replacement:string;try{base=JSON.stringify(expected);replacement=JSON.stringify(next);}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{try{const raw=await this.storage.getItem(this.key(s));if(raw===null)return false;const old=this.validate(s,JSON.parse(raw)),snapshot=JSON.parse(replacement) as SettingsDraft;if(old.pending||snapshot.pending||JSON.stringify(old)!==base)return false;await this.storage.setItem(this.key(s),JSON.stringify(this.validate(s,snapshot)));return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:SettingsScope,operationKey?:string){return this.queue.run(async()=>{try{
  const key=this.key(s);
  const raw=await this.storage.getItem(key);if(operationKey){if(raw===null||this.validate(s,JSON.parse(raw)).pending?.operation_key!==operationKey)return false;}else if(raw===null)return true;else if(this.validate(s,JSON.parse(raw)).pending)throw new ItemError('OPERATION_PENDING');
  await this.storage.removeItem(key);return true;
 }catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
}
