import { ItemError } from '../domain/job-items';
import { supplyKeys, supplySnapshot, decodeSupplyEntry, normalizeSupplyRequest, type SupplyEntry, type SupplyRequest, type CatalogScope, type SupplySnapshot } from '../domain/supply-catalog';
export interface SupplyPort{
 actor():Promise<string|null>;
 read(businessId:string,signal?:AbortSignal):Promise<{data:unknown;error:{code?:string;message?:string;details?:string}|null}>;
 write(request:SupplyRequest):Promise<{data:unknown;error:{code?:string;message?:string;details?:string}|null}>;
}
const record=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new ItemError('INVALID_DATA');return v as Record<string,unknown>;};
function remoteError(e:{code?:string;message?:string;details?:string},read=false):never{
 const known=['AUTH_REQUIRED','ACCESS_DENIED','REFERENCE_UNAVAILABLE','VERSION_CONFLICT','VALIDATION_ERROR','LIMIT_REACHED','IDEMPOTENCY_CONFLICT'];
 if(e.code==='P0001'&&known.includes(e.message??''))throw new ItemError(e.message!,supplyKeys.includes(e.details as typeof supplyKeys[number])?e.details:undefined);
 if(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2'))throw new ItemError('SETUP_REQUIRED');
 throw new ItemError(read?'UNAVAILABLE':'REMOTE_ERROR');
}
export class SupplyCatalog{
 constructor(private port:SupplyPort){}
 private async authorize(scope:CatalogScope,afterResponse=false){const actor=await this.port.actor();if(!actor)throw new ItemError('AUTH_REQUIRED');if(actor!==scope.actorId)throw new ItemError(afterResponse?'SESSION_CHANGED':'ACCESS_DENIED');}
 async read(scope:CatalogScope,signal?:AbortSignal):Promise<{items:SupplyEntry[];role:'owner'|'operator'}>{
  await this.authorize(scope);if(signal?.aborted)throw new ItemError('UNAVAILABLE');let response;try{response=await this.port.read(scope.businessId,signal);}catch{throw new ItemError('UNAVAILABLE');}
  if(signal?.aborted)throw new ItemError('UNAVAILABLE');await this.authorize(scope,true);if(signal?.aborted)throw new ItemError('UNAVAILABLE');
  if(response.error)remoteError(response.error,true);
  const r=record(response.data);if(r.business_id!==scope.businessId||!['owner','operator'].includes(r.role as string)||!Array.isArray(r.items)||r.items.length>1000)throw new ItemError('INVALID_DATA');
  const items=r.items.map(i=>decodeSupplyEntry(i,scope.businessId));if(new Set(items.map(i=>i.id)).size!==items.length)throw new ItemError('INVALID_DATA');
  return {items,role:r.role as 'owner'|'operator'};
 }
 async write(scope:CatalogScope,input:SupplyRequest):Promise<{entry:SupplyEntry;changed:boolean;replayed:boolean}>{
  const request=normalizeSupplyRequest(input);if(request.business_id!==scope.businessId)throw new ItemError('ACCESS_DENIED');await this.authorize(scope);
  const response=await this.port.write(request);await this.authorize(scope,true);if(response.error)remoteError(response.error);
  const wrapper=record(response.data),r=record(wrapper.data);
  if(wrapper.ok!==true||typeof wrapper.replayed!=='boolean'||typeof r.changed!=='boolean')throw new ItemError('INVALID_DATA');
  const entry=decodeSupplyEntry(r.entry,scope.businessId);
  if(entry.kind!==request.kind)throw new ItemError('INVALID_DATA');
  if(request.action==='create'){
   if(r.changed!==true||entry.catalog_version!==1||entry.is_archived)throw new ItemError('INVALID_DATA');
  }else if(entry.id!==request.template_id||entry.catalog_version!==request.expected_version!+(r.changed?1:0))throw new ItemError('INVALID_DATA');
  if(request.action==='create'||request.action==='update'){
   if(supplyKeys.some(k=>supplySnapshot(entry)[k]!==supplySnapshot(request as SupplySnapshot)[k]))throw new ItemError('INVALID_DATA');
  }else if(entry.is_archived!==(request.action==='archive'))throw new ItemError('INVALID_DATA');
  return {entry,changed:r.changed,replayed:wrapper.replayed};
 }
}
