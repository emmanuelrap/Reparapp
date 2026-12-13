import type { Job, JobDetail, JobStatus } from './types';
import { isCalendarDate } from './job-followup';
import { itemUuid } from './job-items';
export const homeStatuses: JobStatus[] = ['new','in_progress','blocked','completed','delivered','cancelled'];
export const activeHomeStatuses: JobStatus[] = ['new','in_progress','blocked','completed'];
export type HomeCursor = {day:string;rank:number;date:string;id:string};
export type HomeSummary = {business_id:string;day:string;total:number;counts:Record<JobStatus,number>;priority_count:number;items:JobDetail[];next_cursor:HomeCursor|null};
export function validHomeCursor(value:unknown):value is HomeCursor {
 const v=value as HomeCursor|null;
 return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===4&&isCalendarDate(v.day)&&Number.isInteger(v.rank)&&v.rank>=0&&v.rank<=3&&isCalendarDate(v.date)&&itemUuid(v.id);
}
export function priorityRank(job:Pick<Job,'status'|'planned_delivery_date'>,day:string):number|null {
 if(['delivered','cancelled'].includes(job.status))return null;
 if(job.planned_delivery_date&&job.planned_delivery_date<day)return 0;
 if(job.status==='blocked')return 1;
 if(job.planned_delivery_date===day)return 2;
 return job.status==='completed'?3:null;
}
export function cursorForJob(job:Job,day:string):HomeCursor|null {
 const rank=priorityRank(job,day);return rank===null?null:{day,rank,date:job.planned_delivery_date??'9999-12-31',id:job.id};
}
export function compareHomeCursors(a:HomeCursor,b:HomeCursor):number {
 return a.rank-b.rank||(a.date<b.date?-1:a.date>b.date?1:0)||(a.id<b.id?-1:a.id>b.id?1:0);
}
export function priorityLabels(job:Job,day:string):string[] {
 const labels:string[]=[];
 if(['delivered','cancelled'].includes(job.status))return labels;
 if(job.planned_delivery_date&&job.planned_delivery_date<day)labels.push('Fecha estimada vencida');
 if(job.status==='blocked')labels.push('Trabajo detenido');
 if(job.planned_delivery_date===day)labels.push('Entrega prevista hoy');
 if(job.status==='completed')labels.push('Listo para entregar');
 return labels;
}
