import {ItemError,itemUuid} from '../domain/job-items';
import {isRepairSector} from '../domain/repair-sectors';
import {normalizeOwnerSetup,normalizeSectorChange,type OwnerSetup,type SectorChange,type BusinessProfile} from '../domain/business-setup';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
import type {BusinessSettingsService} from './business-settings';
import {defaultSettings} from '../domain/business-settings';
export class BusinessSetupService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>,private settings?:Pick<BusinessSettingsService,'write'>){}
 private async rpc(actorId:string,name:string,r:Record<string,unknown>){
  if(await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  let response;try{response=await this.port.rpc(name,r);}catch{throw new ItemError('REMOTE_ERROR');}
  if(await this.actor()!==actorId)throw new ItemError('SESSION_CHANGED');
  if(response.error){const e=response.error;const allowed=['AUTH_REQUIRED','ACCESS_DENIED','EMAIL_UNCONFIRMED','OWNER_EXISTS','USERNAME_TAKEN','VERSION_CONFLICT','VALIDATION_ERROR','IDEMPOTENCY_CONFLICT'];throw new ItemError(e.code==='P0001'&&allowed.includes(e.message??'')?e.message!:['42501','42883'].includes(e.code??'')||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR');}
  if(!response.data||typeof response.data!=='object'||Array.isArray(response.data))throw new ItemError('INVALID_DATA');
  return response.data as Record<string,unknown>;
 }
 async complete(actorId:string,r:OwnerSetup){
  r=normalizeOwnerSetup(r);const {contact_phone,...core}=r;
  if(contact_phone&&!this.settings)throw new ItemError('SETUP_REQUIRED');
  const result=await this.rpc(actorId,'complete_owner_setup',core);const d=result?.data as {business_id:string;actor_id:string;sector:string}|undefined;
  if(result?.ok!==true||typeof result.replayed!=='boolean'||!d||d.actor_id!==actorId||!itemUuid(d.business_id)||d.sector!==r.sector)throw new ItemError('INVALID_DATA');
  // Two persisted operations, not one transaction. Keep the setup journal until both are confirmed.
  if(contact_phone)try{
   if(await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');
   await this.settings!.write({actorId,businessId:d.business_id},{business_id:d.business_id,operation_key:r.operation_key,expected_version:0,fields:{...defaultSettings(),contact_phone}});
   if(await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');
  }catch{throw new ItemError('CONTACT_PENDING');}
  return d;
 }
 async read(actorId:string,businessId:string):Promise<BusinessProfile>{if(!itemUuid(businessId))throw new ItemError('VALIDATION_ERROR');const d=await this.rpc(actorId,'read_business_profile',{business_id:businessId});if(d.business_id!==businessId||!isRepairSector(d.sector)||!Number.isInteger(d.version)||(d.version as number)<1)throw new ItemError('INVALID_DATA');return d as BusinessProfile;}
 async change(actorId:string,r:SectorChange){r=normalizeSectorChange(r);const w=await this.rpc(actorId,'change_business_sector',r);const d=w?.data as BusinessProfile|undefined;if(w?.ok!==true||typeof w.replayed!=='boolean'||!d||d.business_id!==r.business_id||d.sector!==r.sector||!Number.isInteger(d.version)||d.version<r.expected_version||d.version>r.expected_version+1)throw new ItemError('INVALID_DATA');return d;}
}
// Separate actor-scoped journals. Never persist email/password or cross-account payloads.
// Shared within this JS runtime; not a lock across independent processes.
const setupJournalQueue=new SerialQueue();
export class SetupJournal<T extends {operation_key:string;business_id?:string}>{
 private queue=setupJournalQueue;
 constructor(private storage:KeyValueStorage,private normalize:(r:T)=>T,private namespace:string){}
 private key(actor:string,biz=''){if(!itemUuid(actor)||biz&&!itemUuid(biz))throw new ItemError('STORAGE_ERROR');return 'setup-v1:'+this.namespace+':'+actor+':'+biz;}
 read(actor:string,biz=''):Promise<T|null>{return this.queue.run(async()=>{try{const raw=await this.storage.getItem(this.key(actor,biz));if(raw===null)return null;const r=this.normalize(JSON.parse(raw));if('business_id' in r&&r.business_id!==biz)throw Error();return r;}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(actor:string,r:T,biz=''){const normalized=this.normalize(r),raw=JSON.stringify(normalized);return this.queue.run(async()=>{try{const key=this.key(actor,biz),old=await this.storage.getItem(key);if(old!==null&&JSON.stringify(this.normalize(JSON.parse(old)))!==raw)throw Error();if('business_id' in normalized&&normalized.business_id!==biz)throw Error();await this.storage.setItem(key,raw);}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(actor:string,operation:string,biz=''){return this.queue.run(async()=>{try{const key=this.key(actor,biz),old=await this.storage.getItem(key);if(old===null)return;const r=this.normalize(JSON.parse(old));if(r.operation_key!==operation||'business_id' in r&&r.business_id!==biz)throw Error();await this.storage.removeItem(key);}catch{throw new ItemError('STORAGE_ERROR');}});}
}
