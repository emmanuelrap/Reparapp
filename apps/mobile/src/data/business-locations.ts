import {ItemError,itemUuid} from '../domain/job-items';
import {normalizeLocationRequest,decodeLocations,decodeLocationResult,decodeLifecycle,type LocationRequest} from '../domain/business-locations';
import type {TeamScope} from '../domain/worker-team';
import type {WorkshopReadPort} from './workshop-read';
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
 async write(scope:TeamScope,input:LocationRequest){const r=normalizeLocationRequest(input);if(r.business_id!==scope.businessId)throw new ItemError('ACCESS_DENIED');return decodeLocationResult(await this.call(scope,r.action==='close'||r.action==='reopen'?'write_location_lifecycle':'write_subscription_location',r),r);}
}
