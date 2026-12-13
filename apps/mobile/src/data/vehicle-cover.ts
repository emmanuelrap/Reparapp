import {ItemError,itemUuid} from '../domain/job-items';
import {decodeMediaEntry,type MediaEntry} from '../domain/job-media';
import {decodeCover,normalizeCover,type CoverRequest,type CoverScope,type VehicleCover} from '../domain/vehicle-cover';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
export type PhotoCursor={id:string;created_at:string};
export class VehicleCovers{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(actorId:string,name:string,r:Record<string,unknown>,signal?:AbortSignal){
  if(await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');let response;try{response=await this.port.rpc(name,r,signal);}catch{throw new ItemError('REMOTE_ERROR');}if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(response.error){const e=response.error;throw new ItemError(['42501','42883'].includes(e.code??'')||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return response.data;
 }
 async read(actorId:string,businessId:string,vehicleIds:string[],signal?:AbortSignal):Promise<VehicleCover[]>{
  const ids=[...new Set(vehicleIds)];if(![actorId,businessId,...ids].every(itemUuid)||ids.length>50)throw new ItemError('VALIDATION_ERROR');
  const r=await this.call(actorId,'read_vehicle_covers',{business_id:businessId,vehicle_ids:ids},signal) as {business_id:string;items:unknown[]};
  if(!r||r.business_id!==businessId||!Array.isArray(r.items)||r.items.length!==ids.length)throw new ItemError('INVALID_DATA');
  const items=r.items.map(i=>decodeCover(i,businessId,actorId));if(new Set(items.map(i=>i.vehicle_id)).size!==ids.length||items.some(i=>!ids.includes(i.vehicle_id)))throw new ItemError('INVALID_DATA');return items;
 }
 async options(s:CoverScope,cursor:PhotoCursor|null,signal?:AbortSignal):Promise<{items:MediaEntry[];next_cursor:PhotoCursor|null}>{
  if(![s.businessId,s.actorId,s.vehicleId].every(itemUuid)||cursor&&(!itemUuid(cursor.id)||!Number.isFinite(Date.parse(cursor.created_at))))throw new ItemError('VALIDATION_ERROR');
  const r=await this.call(s.actorId,'read_vehicle_photos',{business_id:s.businessId,vehicle_id:s.vehicleId,cursor},signal) as {business_id:string;vehicle_id:string;items:MediaEntry[];next_cursor:PhotoCursor|null};
  if(!r||r.business_id!==s.businessId||r.vehicle_id!==s.vehicleId||!Array.isArray(r.items)||r.items.length>20)throw new ItemError('INVALID_DATA');
  const items=r.items.map(e=>decodeMediaEntry(e,{businessId:s.businessId,actorId:s.actorId,jobId:e.job_id}));
  if(items.some(e=>e.kind!=='photo'||e.state!=='ready')||new Set(items.map(e=>e.id)).size!==items.length)throw new ItemError('INVALID_DATA');
  if(r.next_cursor!==null&&(!r.next_cursor||items.length!==20||r.next_cursor.id!==items.at(-1)!.id||r.next_cursor.created_at!==items.at(-1)!.created_at))throw new ItemError('INVALID_DATA');
  return{items,next_cursor:r.next_cursor};
 }
 async write(s:CoverScope,input:CoverRequest){
  const r=normalizeCover(input);if(r.business_id!==s.businessId||r.vehicle_id!==s.vehicleId)throw new ItemError('ACCESS_DENIED');
  const w=await this.call(s.actorId,'write_vehicle_cover',r) as {ok:boolean;replayed:boolean;data:{business_id:string;vehicle_id:string;media_id:string|null;version:number;changed:boolean}};
  const d=w?.data;if(w?.ok!==true||typeof w.replayed!=='boolean'||typeof d?.changed!=='boolean'||d.business_id!==s.businessId||d.vehicle_id!==s.vehicleId||d.media_id!==r.media_id||d.version!==r.expected_version+(d.changed?1:0))throw new ItemError('INVALID_DATA');return d;
 }
}
// Coordinates instances within this runtime only, not independent processes.
const coverDraftQueue=new SerialQueue();
export class CoverDrafts{
 private queue=coverDraftQueue;constructor(private storage:KeyValueStorage){}
 private key(s:CoverScope){if(![s.actorId,s.businessId,s.vehicleId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `vehicle-cover-v1:${s.actorId}:${s.businessId}:${s.vehicleId}`;}
 private async load(s:CoverScope){const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const r=normalizeCover(JSON.parse(raw));if(r.business_id!==s.businessId||r.vehicle_id!==s.vehicleId)throw Error();return r;}
 read(s:CoverScope):Promise<CoverRequest|null>{return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 write(s:CoverScope,r:CoverRequest){const request=normalizeCover(r);if(request.business_id!==s.businessId||request.vehicle_id!==s.vehicleId)throw new ItemError('ACCESS_DENIED');const raw=JSON.stringify(request);return this.queue.run(async()=>{try{const key=this.key(s),old=await this.load(s);if(old&&JSON.stringify(old)!==raw)throw new ItemError('OPERATION_PENDING');await this.storage.setItem(key,raw);}catch(e){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')throw e;throw new ItemError('STORAGE_ERROR');}});}
 clear(s:CoverScope,operationKey:string){return this.queue.run(async()=>{try{const key=this.key(s),old=await this.load(s);if(!old||old.operation_key!==operationKey)return false;await this.storage.removeItem(key);return true;}catch{throw new ItemError('STORAGE_ERROR');}});}
}
