import { normalizeFollowup, isCalendarDate, jobTransitions, type FollowupRequest } from '../domain/job-followup';
import type { JobStatus } from '../domain/types';
import { ItemError, itemUuid } from '../domain/job-items';
import type { ItemScope } from './job-item-drafts';
export type FollowupState = { job_id: string; job_version: number; status: JobStatus; planned_delivery_date: string | null; delivered_on: string | null; created_at: string };
export function decodeFollowupState(value: unknown): FollowupState {
 const v=value as FollowupState|null;
 if(!v||!itemUuid(v.job_id)||!Number.isSafeInteger(v.job_version)||v.job_version<1||!Object.hasOwn(jobTransitions,v.status)||
 ![v.planned_delivery_date,v.delivered_on].every(d=>d===null||isCalendarDate(d))||
 (v.delivered_on!==null&&v.status!=='delivered')||typeof v.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(v.created_at)||!Number.isFinite(Date.parse(v.created_at)))throw new ItemError('INVALID_DATA');
 return v;
}
export interface FollowupPort {
 actor():Promise<string|null>;
 update(request:FollowupRequest):Promise<{data:unknown;error:{code?:string;message?:string}|null}>;
}
export class SupabaseFollowup {
 constructor(private port:FollowupPort){}
 async update(scope:ItemScope,input:unknown){
  const request=normalizeFollowup(input);
  if(request.business_id!==scope.businessId||request.job_id!==scope.jobId)throw new ItemError('ACCESS_DENIED');
  try{
   if(await this.port.actor()!==scope.actorId)throw new ItemError('AUTH_REQUIRED');
   const {data,error}=await this.port.update(request);
   const actorAfter=await this.port.actor();if(actorAfter!==scope.actorId)throw new ItemError(actorAfter?'SESSION_CHANGED':'AUTH_REQUIRED');
   if(error){const known=['AUTH_REQUIRED','ACCESS_DENIED','VALIDATION_ERROR','REFERENCE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','JOB_CLOSED','LIMIT_REACHED','VERSION_CONFLICT','INVALID_TRANSITION'];
    throw new ItemError(error.code==='P0001'&&known.includes(error.message??'')?error.message!:['42501','42883'].includes(error.code??'')||error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR');}
   const r=data as {ok?:boolean;replayed?:boolean;data?:{job_id?:string;job_version?:number;changed?:boolean;status?:JobStatus;planned_delivery_date?:string|null;delivered_on?:string|null}}|null;
   const v=r?.data;
   if(r?.ok!==true||typeof r.replayed!=='boolean'||!v||v.job_id!==scope.jobId||typeof v.changed!=='boolean'||v.job_version!==request.expected_job_version+(v.changed?1:0)||
    !v.status||!Object.hasOwn(jobTransitions,v.status)||![v.planned_delivery_date,v.delivered_on].every(d=>d===null||isCalendarDate(d))||
    (v.delivered_on!==null&&v.status!=='delivered')||
    (request.action==='set_estimate'?v.planned_delivery_date!==request.planned_delivery_date:v.status!==request.status||v.delivered_on!==request.delivered_on))throw new ItemError('INVALID_DATA');
   return v;
  }catch(e){throw e instanceof ItemError?e:new ItemError('REMOTE_ERROR');}
 }
}
