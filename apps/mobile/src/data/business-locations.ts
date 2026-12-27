import {ItemError,itemUuid} from '../domain/job-items';
import {normalizeLocationRequest,decodeLocations,decodeLocationResult,decodeLifecycle,type LocationRequest} from '../domain/business-locations';
import type {TeamScope} from '../domain/worker-team';
import type {WorkshopReadPort} from './workshop-read';
export type KeptLocations={max_locations:number;locations:{id:string;name:string;active:boolean}[]};
export function decodeKept(input:unknown):KeptLocations{
 const r=input as KeptLocations|null;
 if(!r||!Number.isInteger(r.max_locations)||r.max_locations<1||!Array.isArray(r.locations)||r.locations.some(l=>!l||!itemUuid(l.id)||typeof l.name!=='string'||typeof l.active!=='boolean'))throw new ItemError('INVALID_DATA');
 return {max_locations:r.max_locations,locations:r.locations.map(l=>({id:l.id,name:l.name,active:l.active}))};
}
export class BusinessLocations{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(scope:TeamScope,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(!itemUuid(scope.actorId)||!itemUuid(scope.businessId)||await this.actor()!==scope.actorId)throw new ItemError('ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  const response=await this.port.rpc(name,request,signal);
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(await this.actor()!==scope.actorId)throw new ItemError('SESSION_CHANGED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(response.error){const e=response.error;throw new ItemError(e.code==='P0001'?e.message??'REMOTE_ERROR':e.code==='42501'?'ACCESS_DENIED':e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR',e.code==='P0001'&&['name','timezone','sector'].includes(e.details??'')?e.details!:undefined);}
  return response.data;
 }
 async read(scope:TeamScope,signal?:AbortSignal){return decodeLocations(await this.call(scope,'read_subscription_locations',{business_id:scope.businessId},signal),scope.businessId);}
 async lifecycle(scope:TeamScope,signal?:AbortSignal){return decodeLifecycle(await this.call(scope,'read_location_lifecycle',{business_id:scope.businessId},signal),scope.businessId);}
 // Talleres que siguen activos cuando el plan cubre menos de los que están abiertos.
 async kept(scope:TeamScope,signal?:AbortSignal){return decodeKept(await this.call(scope,'read_kept_locations',{business_id:scope.businessId},signal));}
 async chooseKept(scope:TeamScope,kept:string[]){if(!kept.length||!kept.every(itemUuid))throw new ItemError('VALIDATION_ERROR');return decodeKept(await this.call(scope,'choose_kept_locations',{business_id:scope.businessId,kept}));}
 async write(scope:TeamScope,input:LocationRequest){const r=normalizeLocationRequest(input);if(r.business_id!==scope.businessId)throw new ItemError('ACCESS_DENIED');return decodeLocationResult(await this.call(scope,r.action==='close'||r.action==='reopen'?'write_location_lifecycle':'write_subscription_location',r),r);}
}
