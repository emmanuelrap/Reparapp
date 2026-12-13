import {isCalendarDate} from './job-followup';
import type {JobItem} from './job-items';

export type WarrantyStatus='unspecified'|'pending_duration'|'zero_months'|'delivery_unavailable'|'pending_start'|'pending_service'|'needs_review'|'within_period'|'expires_today'|'expired';
export type WarrantyDates={status:WarrantyStatus;start:string|null;expiresOn:string|null;daysRemaining:number|null;missing:string[]};
export type WarrantyContext={today:string;deliveredOn:string|null;deliveryReady:boolean};
export type WarrantyItem=Pick<JobItem,'kind'|'service_status'|'purchased_on'|'warranty_months'|'warranty_coverage'|'warranty_exclusions'>;

// Calendar months, not elapsed hours or 30-day multiples. Clamp once from original day.
export function addWarrantyMonths(start:string,months:number):string|null{
 if(!isCalendarDate(start)||!Number.isSafeInteger(months)||months<0||months>120)return null;
 const [year,month,day]=start.split('-').map(Number),index=year*12+month-1+months;
 const targetYear=Math.floor(index/12),targetMonth=index%12+1;if(targetYear>9999)return null;
 const leap=targetYear%4===0&&(targetYear%100!==0||targetYear%400===0);
 const last=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][targetMonth-1];
 return `${String(targetYear).padStart(4,'0')}-${String(targetMonth).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`;
}
export function warrantyDates(item:WarrantyItem,context:WarrantyContext):WarrantyDates{
 const start=item.kind==='service'?(context.deliveryReady?context.deliveredOn:null):item.purchased_on;
 const base={start,expiresOn:null,daysRemaining:null};
 const pendingStart=item.kind==='service'?'Entrega efectiva':'Fecha de compra';
 const missing=[...(item.warranty_months===null?['Duración en meses']:[]),...(!start?[pendingStart]:[])];
 const result=(status:WarrantyStatus):WarrantyDates=>({...base,status,missing});
 if(!isCalendarDate(context.today)||(start!==null&&!isCalendarDate(start))||(item.warranty_months!==null&&(!Number.isSafeInteger(item.warranty_months)||item.warranty_months<0||item.warranty_months>120)))return result('needs_review');
 if(item.warranty_months===null&&!item.warranty_coverage?.trim()&&!item.warranty_exclusions?.trim())return result('unspecified');
 if(item.warranty_months===null)return result('pending_duration');
 if(item.warranty_months===0)return result('zero_months');
 if(item.kind==='service'&&!context.deliveryReady)return result('delivery_unavailable');
 if(item.kind==='service'&&item.service_status!=='performed')return {...result('pending_service'),start:null,missing:[...missing,'Servicio realizado']};
 if(!start)return result('pending_start');
 if(start>context.today)return result('needs_review');
 const expiresOn=addWarrantyMonths(start,item.warranty_months);if(!expiresOn)return result('needs_review');
 const daysRemaining=Math.round((Date.parse(expiresOn)-Date.parse(context.today))/86400000);
 return {start,expiresOn,daysRemaining,missing:[],status:daysRemaining<0?'expired':daysRemaining===0?'expires_today':'within_period'};
}
export const warrantyStatusLabels:Record<WarrantyStatus,string>={unspecified:'Garantía sin especificar',pending_duration:'Duración pendiente',zero_months:'0 meses registrados',delivery_unavailable:'Entrega por consultar',pending_start:'Inicio pendiente',pending_service:'Servicio sin realizar',needs_review:'Revisar datos',within_period:'Dentro del plazo',expires_today:'Vence hoy',expired:'Plazo vencido'};
export function warrantyDateLabel(date:string):string{
 if(!isCalendarDate(date))return 'Fecha inválida';const [y,m,d]=date.split('-');return `${d}/${m}/${y}`;
}
