import {ItemError,itemUuid} from '../domain/job-items';
import {isCalendarDate} from '../domain/job-followup';
import type {JobStatus} from '../domain/types';
import type {WorkshopReadPort} from './workshop-read';
import type {JobEstimates} from './job-estimates';
import type {MessageScope} from './customer-message';
export type TrackingLink={id:string;expires_at:string;revoked_at:string|null};
export type TrackingEstimate={revision:number;total_cents:number;currency:'MXN';created_at:string;response:'accepted'|'rejected'|'changes_requested'|null;lines:{kind:'service'|'material';name:string;quantity_milli:number;unit:string;unit_price_cents:number;line_total_cents:number}[]};
export type TrackingView={business:string;asset:string;status:JobStatus;planned_delivery_date:string|null;as_of:string;expires_at:string;estimate:TrackingEstimate|null};
export const validTrackingToken=(token:unknown):token is string=>typeof token==='string'&&/^[0-9a-f]{64}$/.test(token);
export function trackingLink(base:string,token:string){
 if(!validTrackingToken(token))throw new ItemError('INVALID_DATA');let url:URL;try{url=new URL(base);}catch{throw new ItemError('PORTAL_URL_REQUIRED');}
 if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw new ItemError('PORTAL_URL_REQUIRED');
 url.hash='seguimiento='+token;return url.toString();
}
export function incomingTracking(href:string){const url=new URL(href);if(!url.hash.startsWith('#seguimiento='))return null;const params=new URLSearchParams(url.hash.slice(1)),token=params.get('seguimiento');url.hash='';return {token:validTrackingToken(token)&&Array.from(params.keys()).length===1?token:null,cleanUrl:url.toString()};}
function decodeLink(v:unknown):TrackingLink{const d=v as TrackingLink;if(!d||!itemUuid(d.id)||!Number.isFinite(Date.parse(d.expires_at))||d.revoked_at!==null&&!Number.isFinite(Date.parse(d.revoked_at)))throw new ItemError('INVALID_DATA');return {id:d.id,expires_at:d.expires_at,revoked_at:d.revoked_at};}
export class CustomerTracking{
 constructor(private service:JobEstimates){}
 async list(scope:MessageScope,signal?:AbortSignal){const d=await this.service.rpc(scope,'manage_customer_link',{business_id:scope.businessId,job_id:scope.jobId,action:'list'},signal) as {entries:unknown[]};if(!d||!Array.isArray(d.entries)||d.entries.length>100)throw new ItemError('INVALID_DATA');return d.entries.map(decodeLink);}
 async create(scope:MessageScope,operation:string,token:string,version:number){if(!itemUuid(operation)||!validTrackingToken(token)||!Number.isSafeInteger(version)||version<1)throw new ItemError('INVALID_DATA');return decodeLink(await this.service.rpc(scope,'manage_customer_link',{business_id:scope.businessId,job_id:scope.jobId,action:'create',operation_key:operation,token,expected_job_version:version}));}
 async revoke(scope:MessageScope){await this.service.rpc(scope,'manage_customer_link',{business_id:scope.businessId,job_id:scope.jobId,action:'revoke'});}
}
export function decodeTracking(value:unknown):TrackingView{
 const d=value as TrackingView;const stamp=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x));const text=(x:unknown,max:number)=>typeof x==='string'&&x.trim().length>0&&Array.from(x).length<=max;
 if(!d||Object.keys(d).some(k=>!['business','asset','status','planned_delivery_date','as_of','expires_at','estimate'].includes(k))||!text(d.business,200)||!text(d.asset,200)||!['new','in_progress','blocked','completed','delivered','cancelled'].includes(d.status)||d.planned_delivery_date!==null&&!isCalendarDate(d.planned_delivery_date)||!stamp(d.as_of)||!stamp(d.expires_at))throw new ItemError('INVALID_DATA');
 const e=d.estimate;
 if(e!==null){
  if(!e||Object.keys(e).some(k=>!['revision','total_cents','currency','created_at','response','lines'].includes(k))||!Number.isInteger(e.revision)||e.revision<1||e.revision>100||!Number.isSafeInteger(e.total_cents)||e.total_cents<0||e.total_cents>10000000000000||e.currency!=='MXN'||!stamp(e.created_at)||e.response!==null&&!['accepted','rejected','changes_requested'].includes(e.response)||!Array.isArray(e.lines)||e.lines.length<1||e.lines.length>100)throw new ItemError('INVALID_DATA');
  let total=0;for(const l of e.lines){if(!l||Object.keys(l).some(k=>!['kind','name','quantity_milli','unit','unit_price_cents','line_total_cents'].includes(k))||!['service','material'].includes(l.kind)||!text(l.name,200)||!text(l.unit,40)||!Number.isSafeInteger(l.quantity_milli)||l.quantity_milli<1||l.quantity_milli>1000000||!Number.isSafeInteger(l.unit_price_cents)||l.unit_price_cents<0||l.unit_price_cents>100000000||!Number.isSafeInteger(l.line_total_cents)||l.line_total_cents!==Math.round(l.quantity_milli*l.unit_price_cents/1000))throw new ItemError('INVALID_DATA');total+=l.line_total_cents;}if(!Number.isSafeInteger(total)||total!==e.total_cents)throw new ItemError('INVALID_DATA');
 }
 return d;
}
export async function readTracking(port:WorkshopReadPort,token:string,signal:AbortSignal){
 if(!validTrackingToken(token))throw new ItemError('LINK_UNAVAILABLE');if(signal.aborted)throw new ItemError('REMOTE_ERROR');if(!port.rpc)throw new ItemError('SETUP_REQUIRED');const r=await port.rpc('read_customer_tracking',{token},signal);if(signal.aborted)throw new ItemError('REMOTE_ERROR');if(r.error)throw new ItemError(r.error.code==='P0001'?'LINK_UNAVAILABLE':'REMOTE_ERROR');return decodeTracking(r.data);
}
