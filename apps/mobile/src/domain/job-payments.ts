import { ItemError, itemUuid, scaledInput } from './job-items';
import { isCalendarDate, jobTransitions } from './job-followup';
import type { JobStatus } from './types';
export const paymentMethods = { cash: 'Efectivo', transfer: 'Transferencia', card: 'Tarjeta', other: 'Otro' };
export type PaymentMethod = keyof typeof paymentMethods;
export type PaymentRequest = { business_id: string; job_id: string; operation_key: string } & (
 { action: 'record'; amount_cents: number; paid_on: string; method: PaymentMethod | null; note: string | null } |
 { action: 'void'; payment_id: string; reason: string });
export type PaymentEntry = { id: string; business_id: string; job_id: string; kind: 'payment'|'void'; amount_cents: number; paid_on: string; method: PaymentMethod|null; note: string|null; relates_to: string|null; reason: string|null; created_by: string; created_at: string };
export type PaymentSummary = { business_id: string; job_id: string; job_version: number; status: JobStatus; day: string; total_registered_cents: number; item_count: number; unpriced_count: number; paid_cents: number; entries: PaymentEntry[] };
const bad = (code='INVALID_DATA',field?:string):never=>{throw new ItemError(code,field);};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:bad();
const optional=(v:unknown)=>v===null||typeof v==='string'&&Array.from(v).length<=2000;
export function normalizePayment(value:unknown):PaymentRequest {
 const r=object(value);for(const key of ['business_id','job_id','operation_key'])if(!itemUuid(r[key]))bad('VALIDATION_ERROR',key);
 const common={business_id:r.business_id as string,job_id:r.job_id as string,operation_key:r.operation_key as string};
 const keys=r.action==='record'?['business_id','job_id','operation_key','action','amount_cents','paid_on','method','note']:['business_id','job_id','operation_key','action','payment_id','reason'];
 if(Object.keys(r).some(k=>!keys.includes(k)))bad('VALIDATION_ERROR');
 if(r.action==='record'){
  if(!Number.isSafeInteger(r.amount_cents)||(r.amount_cents as number)<1||(r.amount_cents as number)>100000000)bad('VALIDATION_ERROR','amount');
  if(!isCalendarDate(r.paid_on))bad('VALIDATION_ERROR','date');
  const method=r.method??null,note=r.note??null;if(method!==null&&(typeof method!=='string'||!Object.hasOwn(paymentMethods,method)))bad('VALIDATION_ERROR','method');
  if(!optional(note))bad('VALIDATION_ERROR','note');
  return {...common,action:'record',amount_cents:r.amount_cents as number,paid_on:r.paid_on as string,method:method as PaymentMethod|null,note:typeof note==='string'?note.trim()||null:null};
 }
 if(r.action!=='void'||!itemUuid(r.payment_id)||typeof r.reason!=='string'||!r.reason.trim()||Array.from(r.reason.trim()).length>2000)bad('VALIDATION_ERROR','reason');
 return {...common,action:'void',payment_id:r.payment_id as string,reason:(r.reason as string).trim()};
}
export function paymentAmount(text:string){return scaledInput(text,2,100000000,'amount',true);}
export function decodePaymentEntry(value:unknown,business:string,job:string):PaymentEntry {
 const e=object(value);if(!itemUuid(e.id)||e.business_id!==business||e.job_id!==job||!itemUuid(e.created_by)||!Number.isSafeInteger(e.amount_cents)||(e.amount_cents as number)<1||(e.amount_cents as number)>100000000||!isCalendarDate(e.paid_on)||typeof e.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(e.created_at)||!Number.isFinite(Date.parse(e.created_at))||!optional(e.note)||!optional(e.reason)||e.method!==null&&(typeof e.method!=='string'||!Object.hasOwn(paymentMethods,e.method)))bad();
 if(e.kind==='payment'){if(e.relates_to!==null||e.reason!==null)bad();}
 else if(e.kind==='void'){if(!itemUuid(e.relates_to)||e.relates_to===e.id||typeof e.reason!=='string'||!e.reason.trim()||e.note!==null)bad();}else bad();
 return e as unknown as PaymentEntry;
}
export function decodePaymentSummary(value:unknown,business:string,job:string):PaymentSummary {
 const s=object(value);if(s.business_id!==business||s.job_id!==job||!isCalendarDate(s.day)||typeof s.status!=='string'||!Object.hasOwn(jobTransitions,s.status))bad();
 for(const key of ['job_version','total_registered_cents','item_count','unpriced_count','paid_cents'])if(!Number.isSafeInteger(s[key])||(s[key] as number)<(key==='job_version'?1:0))bad();
 if((s.total_registered_cents as number)>((s.item_count as number)-(s.unpriced_count as number))*100000000000||(s.item_count as number)>500||(s.unpriced_count as number)>(s.item_count as number)||!Array.isArray(s.entries)||s.entries.length>500)bad();
 const entries=(s.entries as unknown[]).map(e=>decodePaymentEntry(e,business,job));
 const ids=new Map(entries.map(e=>[e.id,e]));if(ids.size!==entries.length)bad();
 const voids=new Set<string>();let total=0;
 for(let i=0;i<entries.length;i++){
  const e=entries[i],prev=entries[i-1];if(e.paid_on>(s.day as string))bad();
  if(prev&&(prev.created_at>e.created_at||prev.created_at===e.created_at&&prev.id>=e.id))bad();
  if(e.kind==='void'){const original=ids.get(e.relates_to!);if(!original||original.kind!=='payment'||original.amount_cents!==e.amount_cents||original.paid_on!==e.paid_on||original.method!==e.method||original.created_at>e.created_at||voids.has(original.id))bad();voids.add(e.relates_to!);}
  total+=e.kind==='payment'?e.amount_cents:-e.amount_cents;
 }
 if(total!==s.paid_cents||!Number.isSafeInteger(total))bad();
 return {...s,entries} as PaymentSummary;
}
export function paymentBalance(s:Pick<PaymentSummary,'item_count'|'unpriced_count'|'total_registered_cents'|'paid_cents'>){
 const complete=s.item_count>0&&s.unpriced_count===0;
 const balance=complete?s.total_registered_cents-s.paid_cents:null;
 const label=balance===null?'Saldo sin determinar':balance<0?'Saldo a favor':balance===0?(s.paid_cents===0?'Sin importe por cobrar':'Pagado'):s.paid_cents===0?'Sin pagos':'Pago parcial';
 return {complete,balance,label};
}
export function paymentErrorMessage(e:unknown){
 if(!(e instanceof ItemError))return 'No se confirmó el pago. Conserva el borrador y reintenta.';
 const messages:Record<string,string>={VALIDATION_ERROR:'Revisa el importe positivo, la fecha y los campos del movimiento.',SETUP_REQUIRED:'El registro de pagos aún no está habilitado. Si tienes un borrador, consérvala y contacta a soporte.',ALREADY_VOIDED:'Ese pago ya fue anulado. Actualiza el historial.',ACCESS_DENIED:'No tienes permiso para registrar o anular este movimiento.',AUTH_REQUIRED:'Inicia sesión para continuar.', SESSION_CHANGED:'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.',REFERENCE_UNAVAILABLE:'El trabajo o pago no está disponible.',JOB_CLOSED:'No se registran nuevos abonos en un trabajo cancelado.',LIMIT_REACHED:'Se alcanzó el límite de movimientos o historial.',STORAGE_ERROR:'No se pudo conservar el borrador. Reintenta sin borrar datos.',IDEMPOTENCY_CONFLICT:'La clave pertenece a otro guardado; conserva el borrador y consulta al administrador.',INVALID_DATA:'La respuesta no confirma este movimiento; conserva los datos.'};
 return messages[e.code]??'No se confirmó el pago. Vuelve a intentarlo con los mismos datos sin cambiar datos.';
}
