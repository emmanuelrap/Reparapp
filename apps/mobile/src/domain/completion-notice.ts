import {ItemError,itemUuid} from './job-items';
import {normalizeSettingsFields,type SettingsFields} from './business-settings';
import {templateMessage} from './customer-message';
export type NoticeHandling='used'|'dismissed';
export type CompletionNotice={event_id:string;business_id:string;job_id:string;job_version:number;created_by:string;created_at:string;snapshot:{customer_name:string;phone:string|null;vehicle_description:string;workshop_name:string;settings:SettingsFields};snapshot_mode:'at_completion'|'recovered';handling:NoticeHandling|null;handled_by:string|null;handled_at:string|null};
const timestamp=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const object=(v:unknown,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(v,k));
export function decodeCompletionNotice(input:unknown,businessId:string,jobId:string):CompletionNotice{
 const r=input as CompletionNotice;
 const fail=()=>{throw new ItemError('INVALID_DATA');};
 if(!object(r,['event_id','business_id','job_id','job_version','created_by','created_at','snapshot','snapshot_mode','handling','handled_by','handled_at'])||![r.event_id,r.business_id,r.job_id,r.created_by].every(itemUuid)||r.business_id!==businessId||r.job_id!==jobId||!Number.isInteger(r.job_version)||r.job_version<1||r.job_version>2147483647||!timestamp(r.created_at)||!['at_completion','recovered'].includes(r.snapshot_mode))return fail();
 const s=r.snapshot;
 if(!object(s,['customer_name','phone','vehicle_description','workshop_name','settings'])||[s.customer_name,s.vehicle_description,s.workshop_name].some(v=>typeof v!=='string'||!v.trim()||Array.from(v).length>200)||s.phone!==null&&(typeof s.phone!=='string'||Array.from(s.phone).length>40))return fail();
 if(r.handling===null?(r.handled_by!==null||r.handled_at!==null):(!['used','dismissed'].includes(r.handling)||!itemUuid(r.handled_by)||!timestamp(r.handled_at)))return fail();
 let settings:SettingsFields;try{settings=normalizeSettingsFields(s.settings);}catch{return fail();}
 return {...r,snapshot:{...s,settings}};
}
export function completionMessage(notice:CompletionNotice){const s=notice.snapshot;return templateMessage('completed',s.customer_name,s.vehicle_description,s.workshop_name,s.settings);}
