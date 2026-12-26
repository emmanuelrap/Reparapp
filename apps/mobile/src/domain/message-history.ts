import {ItemError,itemUuid} from './job-items';
import type {MessageArtifact} from '../data/customer-message';
export type MessageChannel='whatsapp'|'share'|'file';
export type MessageOutcome='prepared'|'opened'|'unconfirmed'|'cancelled'|'downloaded'|'failed';
export type MessagePreparation={business_id:string;job_id:string;operation_key:string;channel:MessageChannel;phone:string;content_text:string;artifact:MessageArtifact|null};
export type MessageHistoryEntry={id:string;business_id:string;job_id:string;actor_user_id:string;created_at:string;channel:MessageChannel;phone:string;outcome:MessageOutcome;outcome_at:string|null;artifact:Omit<MessageArtifact,'content_text'> & {content_text?:string|null}|null;content_text?:string};
export type MessageCursor={at:string;id:string};
const channels=['whatsapp','share','file'],outcomes=['prepared','opened','unconfirmed','cancelled','downloaded','failed'];
function record(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw new ItemError('INVALID_DATA');return value as Record<string,unknown>;}
function stamp(value:unknown):value is string{return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));}
function artifact(value:unknown,full:boolean){
 if(value===null)return null;const v=record(value);
 const keys=['name','mime','media_id','page','total_pages',...(full?['content_text']:[])];
 if(Object.keys(v).some(k=>!keys.includes(k))||!keys.every(k=>Object.hasOwn(v,k)))throw new ItemError('INVALID_DATA');
 if(v.media_id===null){
  if(v.name!=='resumen.png'||v.mime!=='image/png'||!Number.isInteger(v.page)||(v.page as number)<0||(v.page as number)>999||!Number.isInteger(v.total_pages)||(v.total_pages as number)<1||(v.total_pages as number)>1000||(v.page as number)>=(v.total_pages as number)||full&&(typeof v.content_text!=='string'||Array.from(v.content_text).length>10000))throw new ItemError('INVALID_DATA');
 }else if(!itemUuid(v.media_id)||v.page!==null||v.total_pages!==null||full&&v.content_text!==null||!(v.name==='avance.jpg'&&v.mime==='image/jpeg'||v.name==='avance.mp4'&&v.mime==='video/mp4'))throw new ItemError('INVALID_DATA');
 return {...v} as MessageHistoryEntry['artifact'];
}
export function normalizePreparation(value:MessagePreparation):MessagePreparation{
 const v=record(value);const keys=['business_id','job_id','operation_key','channel','phone','content_text','artifact'];
 try{
  if(Object.keys(v).some(k=>!keys.includes(k))||!keys.every(k=>Object.hasOwn(v,k))||![v.business_id,v.job_id,v.operation_key].every(itemUuid)||!channels.includes(v.channel as string)||typeof v.phone!=='string'||Array.from(v.phone).length>40||typeof v.content_text!=='string'||Array.from(v.content_text).length>400000||v.channel!=='file'&&!v.content_text.trim()||v.channel==='file'&&v.phone!=='')throw Error();
  const a=artifact(v.artifact,true);if((v.channel==='file')!==(a!==null))throw Error();
  return {business_id:value.business_id,job_id:value.job_id,operation_key:value.operation_key,channel:value.channel,phone:value.phone,content_text:value.content_text,artifact:a as MessageArtifact|null};
 }catch{throw new ItemError('VALIDATION_ERROR');}
}
export function decodeMessageEntry(value:unknown,businessId:string,jobId:string,full:boolean):MessageHistoryEntry{
 const v=record(value),keys=['id','business_id','job_id','actor_user_id','created_at','channel','phone','outcome','outcome_at','artifact',...(full?['content_text']:[])];
 // Keep the compound checks explicit; outcome timestamps belong only to terminal observations.
 if(Object.keys(v).some(k=>!keys.includes(k))||!keys.every(k=>Object.hasOwn(v,k))||!itemUuid(v.id)||v.business_id!==businessId||v.job_id!==jobId||!itemUuid(v.actor_user_id)||!stamp(v.created_at)||!channels.includes(v.channel as string)||typeof v.phone!=='string'||Array.from(v.phone).length>40||!outcomes.includes(v.outcome as string)||(v.outcome==='prepared'?v.outcome_at!==null:!stamp(v.outcome_at))||full&&(typeof v.content_text!=='string'||Array.from(v.content_text).length>400000))throw new ItemError('INVALID_DATA');
 const a=artifact(v.artifact,full);
 if((v.channel==='file')!==(a!==null)||v.channel==='file'&&v.phone!==''||v.outcome==='opened'&&v.channel!=='whatsapp'||v.outcome==='downloaded'&&v.channel!=='file')throw new ItemError('INVALID_DATA');
 return {...v,artifact:a} as MessageHistoryEntry;
}
export function normalizeMessageCursor(value:unknown):MessageCursor|null{
 if(value===null)return null;const v=record(value);if(Object.keys(v).length!==2||!stamp(v.at)||!itemUuid(v.id))throw new ItemError('INVALID_DATA');return {at:v.at,id:v.id as string};
}
export function decodeMessagePage(value:unknown,businessId:string,jobId:string){
 const v=record(value);if(!Array.isArray(v.items)||v.items.length>20)throw new ItemError('INVALID_DATA');
 const items=v.items.map(i=>decodeMessageEntry(i,businessId,jobId,false)),next=normalizeMessageCursor(v.next_cursor);
 if(new Set(items.map(i=>i.id)).size!==items.length||next&&(items.length!==20||next.id!==items.at(-1)?.id||next.at!==items.at(-1)?.created_at))throw new ItemError('INVALID_DATA');
 return {items,next_cursor:next};
}
export function messageHistoryError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'El historial compartido aún no está habilitado. Conserva tu borrador.':e instanceof ItemError&&e.code==='ACCESS_DENIED'?'Tu acceso cambió. Actualiza tus accesos antes de continuar.':'No se pudo consultar o registrar la preparación. Conserva tu borrador y reintenta.';}
