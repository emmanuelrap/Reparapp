import {ItemError} from '../domain/job-items';
import {isCalendarDate} from '../domain/job-followup';
import type {JobEstimates} from './job-estimates';
import type {MessageScope} from './customer-message';
import type {CustomerDocument} from './job-documents';
import {money} from '../domain/job-items';
export type PeriodReport={business_id:string;from:string;to:string;timezone:string;as_of:string;currency:'MXN';net_payments_cents:number;received_jobs:number;completed_jobs:number;cohort_balance_cents:number;cohort_without_total:number;services:{name:string;unit:string;quantity_milli:number;jobs:number}[]};
export function validatePeriod(from:string,to:string){
 if(!isCalendarDate(from)||from>'9998-12-31')throw new ItemError('VALIDATION_ERROR','from');
 if(!isCalendarDate(to)||to>'9998-12-31'||to<from||(Date.parse(to)-Date.parse(from))/86400000>365)throw new ItemError('VALIDATION_ERROR','to');
}
export async function readPeriod(service:JobEstimates,scope:Pick<MessageScope,'actorId'|'businessId'>,from:string,to:string,signal?:AbortSignal):Promise<PeriodReport>{
 validatePeriod(from,to);const d=await service.rpc(scope,'read_business_period',{business_id:scope.businessId,from,to},signal) as PeriodReport;
 if(!d||d.business_id!==scope.businessId||d.from!==from||d.to!==to||d.currency!=='MXN'||!Number.isFinite(Date.parse(d.as_of))||!Number.isSafeInteger(d.net_payments_cents)||['received_jobs','completed_jobs','cohort_balance_cents','cohort_without_total'].some(k=>!Number.isSafeInteger(d[k as keyof PeriodReport])||Number(d[k as keyof PeriodReport])<0)||!Array.isArray(d.services)||d.services.length>20||d.services.some(s=>!s||typeof s.name!=='string'||!s.name.trim()||Array.from(s.name).length>200||typeof s.unit!=='string'||!s.unit.trim()||Array.from(s.unit).length>40||!Number.isSafeInteger(s.jobs)||s.jobs<1||!Number.isSafeInteger(s.quantity_milli)||s.quantity_milli<1)||new Set(d.services.map(s=>JSON.stringify([s.name,s.unit]))).size!==d.services.length)throw new ItemError('INVALID_DATA');
 if(typeof d.timezone!=='string'||!d.timezone.trim())throw new ItemError('INVALID_DATA');
 try{new Intl.DateTimeFormat('es-MX',{timeZone:d.timezone});}catch{throw new ItemError('INVALID_DATA');}return d;
}
export function periodDocument(d:PeriodReport):CustomerDocument{return {kind:'reporte',title:'Reporte del negocio',text:[`Periodo: ${d.from} a ${d.to}`,`Zona: ${d.timezone}`,`Consulta: ${d.as_of}`,`Pagos netos por fecha del pago: ${money(d.net_payments_cents)}`,`Trabajos recibidos: ${d.received_jobs}`,`Trabajos con terminación registrada: ${d.completed_jobs}`,`Saldo actual de trabajos recibidos en el periodo: ${money(d.cohort_balance_cents)}`,`Trabajos del periodo sin total definido: ${d.cohort_without_total}`,'','Servicios realizados en trabajos recibidos en el periodo (hasta 20):',...d.services.map(s=>`${s.name}: ${s.jobs} ${s.jobs===1?'trabajo':'trabajos'} · cantidad ${s.quantity_milli/1000} ${s.unit}`),'','Los pagos netos descuentan anulaciones en la fecha original del pago; no son ganancias ni contabilidad. Saldo y servicios representan el estado actual, excluyen cancelados y no presumen cero donde faltan conceptos o precios. Cada trabajo terminado se cuenta una vez por periodo aunque regrese a proceso. Reporte privado; no es factura.'].join('\n')};}
