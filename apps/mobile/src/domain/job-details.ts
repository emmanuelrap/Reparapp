import { ItemError, itemUuid } from './job-items';
export type DetailsRequest = {business_id:string;job_id:string;operation_key:string;expected_version:number;changes:Partial<Record<'intake_reason'|'diagnosis'|'internal_note',string|null>>;reason:string|null};
const fail=():never=>{throw new ItemError('VALIDATION_ERROR');};
export function detailsText(value:unknown,max:number,required=false):string|null {
 if(value===null&&!required)return null;if(typeof value!=='string')return fail();
 const text=value.trim();if(Array.from(text).length>max||required&&!text)return fail();return text||null;
}
export function normalizeDetails(input:unknown):DetailsRequest {
 if(!input||typeof input!=='object'||Array.isArray(input))return fail();
 const r=input as Record<string,unknown>;
 if(Object.keys(r).some(k=>!['business_id','job_id','operation_key','expected_version','changes','reason'].includes(k))||![r.business_id,r.job_id,r.operation_key].every(itemUuid)||!Number.isInteger(r.expected_version)||(r.expected_version as number)<1||(r.expected_version as number)>2147483646)return fail();
 if(!r.changes||typeof r.changes!=='object'||Array.isArray(r.changes))return fail();
 const entries=Object.entries(r.changes);if(!entries.length||entries.some(([k])=>!['intake_reason','diagnosis','internal_note'].includes(k)))return fail();
 return {business_id:r.business_id as string,job_id:r.job_id as string,operation_key:r.operation_key as string,expected_version:r.expected_version as number,changes:Object.fromEntries(entries.map(([k,v])=>[k,detailsText(v,k==='intake_reason'?2000:4000,k==='intake_reason')])),reason:detailsText(r.reason??null,1000)};
}
