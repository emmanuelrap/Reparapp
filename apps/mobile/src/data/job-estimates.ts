import {ItemError,itemUuid,type JobItem} from '../domain/job-items';
import type {MessageScope} from './customer-message';
import type {WorkshopReadPort} from './workshop-read';
import {SerialQueue,type KeyValueStorage} from './storage';
import {normalizeRequestedServices,validServiceDraft,type RequestedService,type RequestedServiceFields} from '../domain/reception-services';

export const estimateStatuses={pending:'Pendiente de respuesta',accepted:'Aceptado',rejected:'Rechazado',changes_requested:'Solicita cambios'} as const;
export type EstimateStatus=keyof typeof estimateStatuses;
export const estimateChannels={in_person:'En persona',phone:'Teléfono',whatsapp:'WhatsApp',other:'Otro medio'} as const;
export type EstimateRequest={business_id:string;job_id:string;operation_key:string;expected_job_version:number;action:'issue'|'respond'|'add_services';services:RequestedService[]|null;lines:{item_id:string;item_version:number}[]|null;estimate_id:string|null;status:Exclude<EstimateStatus,'pending'>|null;channel:keyof typeof estimateChannels|null;note:string|null};
export type EstimateLine={item_id:string;kind:'service'|'material';name:string;quantity_milli:number;unit:string;unit_price_cents:number;line_total_cents:number};
export type JobEstimate={id:string;business_id:string;job_id:string;revision:number;customer_name:string;lines:EstimateLine[];total_cents:number;currency:'MXN';created_by:string;created_at:string;matches_current:boolean;response:null|{business_id:string;job_id:string;estimate_id:string;status:Exclude<EstimateStatus,'pending'>;channel:keyof typeof estimateChannels;note:string|null;recorded_by:string;recorded_at:string}};
const positive=(v:unknown,max=999999999):v is number=>Number.isSafeInteger(v)&&(v as number)>0&&(v as number)<=max;
const money=(v:unknown,max=10000000000000):v is number=>Number.isSafeInteger(v)&&(v as number)>=0&&(v as number)<=max;
export const estimateEligible=(i:JobItem)=>i.unit_price_cents!==null&&(i.kind==='service'?i.service_status==='requested':i.material_status!=='used');
export const estimateMoney=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
export function normalizeEstimate(input:EstimateRequest):EstimateRequest{
 const r=input,keys=['business_id','job_id','operation_key','expected_job_version','action','lines','estimate_id','status','channel','note','services'];
 const invalid=()=>{throw new ItemError('VALIDATION_ERROR');};
 if(!r||Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||![r.business_id,r.job_id,r.operation_key].every(itemUuid)||!positive(r.expected_job_version))invalid();
 if(r.action==='add_services'){
  if(r.lines!==null||r.estimate_id!==null||r.status!==null||r.channel!==null||r.note!==null||!Array.isArray(r.services)||!r.services.length)invalid();
  try{return {...r,services:normalizeRequestedServices(r.services)};}catch{throw new ItemError('VALIDATION_ERROR');}
 }
 if(r.services!==null)invalid();
 if(r.action==='issue'){
  if(r.estimate_id!==null||r.status!==null||r.channel!==null||r.note!==null||!Array.isArray(r.lines)||!r.lines.length||r.lines.length>100)invalid();
  if(r.lines!.some(l=>!l||Object.keys(l).length!==2||!itemUuid(l.item_id)||!positive(l.item_version))||new Set(r.lines!.map(l=>l.item_id)).size!==r.lines!.length)invalid();
  return {...r,lines:r.lines!.map(l=>({...l})).sort((a,b)=>a.item_id.localeCompare(b.item_id))};
 }
 if(r.action!=='respond'||r.lines!==null||!itemUuid(r.estimate_id)||!['accepted','rejected','changes_requested'].includes(r.status??'')||!Object.hasOwn(estimateChannels,r.channel??'')||r.note!==null&&(typeof r.note!=='string'||Array.from(r.note).length>500))invalid();
 return {...r,note:r.note?.trim()||null};
}
export function decodeEstimate(input:unknown,s:MessageScope):JobEstimate{
 const e=input as JobEstimate,invalid=()=>{throw new ItemError('INVALID_DATA');};
 if(!e||e.business_id!==s.businessId||e.job_id!==s.jobId||![e.id,e.created_by].every(itemUuid)||!positive(e.revision,100)||typeof e.customer_name!=='string'||!e.customer_name.trim()||Array.from(e.customer_name).length>200||!Number.isFinite(Date.parse(e.created_at))||e.currency!=='MXN'||typeof e.matches_current!=='boolean'||!money(e.total_cents)||!Array.isArray(e.lines)||!e.lines.length||e.lines.length>100)invalid();
 for(const l of e.lines)if(!l||!itemUuid(l.item_id)||!['service','material'].includes(l.kind)||typeof l.name!=='string'||!l.name.trim()||Array.from(l.name).length>200||typeof l.unit!=='string'||!l.unit.trim()||Array.from(l.unit).length>40||!positive(l.quantity_milli,1000000)||!money(l.unit_price_cents,100000000)||!money(l.line_total_cents)||l.line_total_cents!==Math.round(l.quantity_milli*l.unit_price_cents/1000))invalid();
 if(new Set(e.lines.map(l=>l.item_id)).size!==e.lines.length||e.lines.reduce((n,l)=>n+l.line_total_cents,0)!==e.total_cents)invalid();
 const r=e.response;if(r!==null&&(!r||r.business_id!==s.businessId||r.job_id!==s.jobId||r.estimate_id!==e.id||!['accepted','rejected','changes_requested'].includes(r.status)||!Object.hasOwn(estimateChannels,r.channel)||!itemUuid(r.recorded_by)||!Number.isFinite(Date.parse(r.recorded_at))||r.note!==null&&(typeof r.note!=='string'||Array.from(r.note).length>500)))invalid();
 // Keep only the estimate contract; sharing is separately restricted by estimateText.
 return {id:e.id,business_id:e.business_id,job_id:e.job_id,revision:e.revision,customer_name:e.customer_name,
  lines:e.lines.map(l=>({item_id:l.item_id,kind:l.kind,name:l.name,quantity_milli:l.quantity_milli,unit:l.unit,unit_price_cents:l.unit_price_cents,line_total_cents:l.line_total_cents})),
  total_cents:e.total_cents,currency:e.currency,created_by:e.created_by,created_at:e.created_at,matches_current:e.matches_current,
  response:r===null?null:{business_id:r.business_id,job_id:r.job_id,estimate_id:r.estimate_id,status:r.status,channel:r.channel,note:r.note,recorded_by:r.recorded_by,recorded_at:r.recorded_at}};
}
export function estimateText(e:JobEstimate){return [`Presupuesto · Versión ${e.revision}`,`Cliente: ${e.customer_name}`,...e.lines.map(l=>`${l.name} · ${l.quantity_milli/1000} ${l.unit} · ${estimateMoney(l.line_total_cents)}`),`Total: ${estimateMoney(e.total_cents)} MXN`,`Respuesta: ${estimateStatuses[e.response?.status??'pending']}`,'Presupuesto de conceptos; no acredita ejecución, pago ni firma del cliente.'].join('\n');}

export class JobEstimates{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 async rpc(s:Pick<MessageScope,'actorId'|'businessId'>,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(![s.actorId,s.businessId].every(itemUuid)||await this.actor()!==s.actorId)throw new ItemError('ACCESS_DENIED');
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  let r;try{r=await this.port.rpc(name,request,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==s.actorId)throw new ItemError('SESSION_CHANGED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(r.error)throw new ItemError(r.error.code==='42501'||r.error.code==='42883'||r.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':r.error.code==='P0001'?r.error.message??'REMOTE_ERROR':'REMOTE_ERROR');return r.data;
 }
 async read(s:MessageScope,signal?:AbortSignal){
  if(!itemUuid(s.jobId))throw new ItemError('ACCESS_DENIED');
  const r=await this.rpc(s,'read_job_estimates',{business_id:s.businessId,job_id:s.jobId},signal) as {entries:unknown[]};
  if(!r||!Array.isArray(r.entries)||r.entries.length>100)throw new ItemError('INVALID_DATA');const entries=r.entries.map(e=>decodeEstimate(e,s));
  if(new Set(entries.map(e=>e.id)).size!==entries.length||entries.some((e,i)=>e.revision!==entries.length-i))throw new ItemError('INVALID_DATA');return entries;
 }
 async write(s:MessageScope,input:EstimateRequest){
  const request=normalizeEstimate(input);if(request.business_id!==s.businessId||request.job_id!==s.jobId)throw new ItemError('ACCESS_DENIED');
  if(request.action==='add_services'){
   const r=await this.rpc(s,'write_job_estimate',request) as {ok:boolean;replayed:boolean;data:{item_ids:string[];job_version:number}};
   if(r?.ok!==true||typeof r.replayed!=='boolean'||!r.data||!Array.isArray(r.data.item_ids)||r.data.item_ids.length!==request.services!.length||!r.data.item_ids.every(itemUuid)||new Set(r.data.item_ids).size!==r.data.item_ids.length||r.data.job_version!==request.expected_job_version+1)throw new ItemError('INVALID_DATA');return r.data;
  }
  const r=await this.rpc(s,'write_job_estimate',request) as {ok:boolean;replayed:boolean;data:{estimate_id:string;revision:number;status:EstimateStatus}};
  if(r?.ok!==true||typeof r.replayed!=='boolean'||!r.data||!itemUuid(r.data.estimate_id)||!positive(r.data.revision,100)||r.data.status!==(request.action==='issue'?'pending':request.status)||request.action==='respond'&&r.data.estimate_id!==request.estimate_id)throw new ItemError('INVALID_DATA');return r.data;
 }
}
// Coordinates instances in this JS runtime only, not independent processes.
const estimateJournalQueue=new SerialQueue();
export class EstimateJournal{
 private queue=estimateJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:MessageScope){if(![s.actorId,s.businessId,s.jobId].every(itemUuid))throw new ItemError('STORAGE_ERROR');return `estimate-v1:${s.actorId}:${s.businessId}:${s.jobId}`;}
 private async load(s:MessageScope){const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const r=normalizeEstimate(JSON.parse(raw));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();return r;}
 private async loadServices(s:MessageScope){const raw=await this.storage.getItem(this.key(s)+':services');if(raw===null)return null;const fields=JSON.parse(raw);if(!validServiceDraft(fields))throw Error();return fields;}
 read(s:MessageScope){return this.queue.run(async()=>{try{return await this.load(s);}catch{throw new ItemError('STORAGE_ERROR');}});}
 save(s:MessageScope,input:EstimateRequest){const snapshot=JSON.stringify(input);return this.queue.run(async()=>{try{const r=normalizeEstimate(JSON.parse(snapshot));if(r.business_id!==s.businessId||r.job_id!==s.jobId)throw Error();const old=await this.load(s);if(old&&JSON.stringify(old)!==JSON.stringify(r))throw Error();await this.storage.setItem(this.key(s),JSON.stringify(r));}catch{throw new ItemError('STORAGE_ERROR');}});}
 clear(s:MessageScope,op:string){return this.queue.run(async()=>{try{const old=await this.load(s);if(old&&old.operation_key!==op)throw Error();if(old)await this.storage.removeItem(this.key(s));}catch{throw new ItemError('STORAGE_ERROR');}});}
 readServices(s:MessageScope){return this.queue.run(async()=>{try{return await this.loadServices(s)??[];}catch{throw new ItemError('STORAGE_ERROR');}});}
 saveServices(s:MessageScope,fields:RequestedServiceFields[]){
  if(!validServiceDraft(fields))throw new ItemError('STORAGE_ERROR');const raw=JSON.stringify(fields);
  return this.queue.run(async()=>{try{if(await this.load(s))throw Error();await this.loadServices(s);await this.storage.setItem(this.key(s)+':services',raw);}catch{throw new ItemError('STORAGE_ERROR');}});
 }
 clearServices(s:MessageScope,op?:string){return this.queue.run(async()=>{try{if(op){const intent=await this.load(s);if(!intent||intent.operation_key!==op||intent.action!=='add_services')throw Error();}if(await this.loadServices(s))await this.storage.removeItem(this.key(s)+':services');}catch{throw new ItemError('STORAGE_ERROR');}});}
}
