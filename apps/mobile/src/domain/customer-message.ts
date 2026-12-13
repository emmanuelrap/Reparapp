import {assetLabel} from './repair-sectors';
import {ItemError} from './job-items';
import type {JobDetail} from './types';
import {itemTotals,lineTotal,money,type JobItem} from './job-items';
import {paymentBalance,type PaymentSummary} from './job-payments';
import type {SettingsFields} from './business-settings';
import {addWarrantyMonths} from './job-warranties';
import {isCalendarDate} from './job-followup';

export const messageTemplates={received:'Recepción',progress:'Avance',blocked:'Detención',completed:'Terminación'} as const;
export type MessageTemplate=keyof typeof messageTemplates;
export function whatsappPhone(input:string):string {
 input=input.trim();
 if(!/^[+\d\s().-]+$/.test(input)||input.indexOf('+')>0||(input.match(/\+/g)?.length??0)>1)throw new ItemError('VALIDATION_ERROR','phone');
 const digits=input.replace(/[^\d]/g,'');
 if(input.trim().startsWith('+')){if(!/^[1-9]\d{7,14}$/.test(digits))throw new ItemError('VALIDATION_ERROR','phone');return digits;}
 if(/^\d{10}$/.test(digits))return '52'+digits;
 if(/^52\d{10}$/.test(digits))return digits;
 throw new ItemError('VALIDATION_ERROR','phone');
}
export function whatsappUrl(phone:string,text:string){
 if(!text.trim()||text.length>16000)throw new ItemError('VALIDATION_ERROR','text');
 return `https://wa.me/${whatsappPhone(phone)}?text=${encodeURIComponent(text)}`;
}
export function templateMessage(template:MessageTemplate,customer:string,vehicle:string,workshop:string,settings?:SettingsFields){
 const body={received:`Recibimos: ${vehicle}. Te avisaremos del diagnóstico y presupuesto.`,progress:`Te compartimos un avance del trabajo de ${vehicle}.`,blocked:`El trabajo de ${vehicle} está detenido. Te compartimos el motivo y el siguiente paso.`,completed:`El trabajo de ${vehicle} está terminado. Comunícate con nosotros para coordinar la entrega.`};
 const custom=settings?.[`template_${template}`];
 const vars:Record<string,string>={cliente:customer,vehiculo:vehicle,taller:workshop};
 const text=custom?custom.replace(/\{(cliente|vehiculo|taller)\}/g,(_match,key:string)=>vars[key]):`Hola, ${customer}. ${body[template]}`;
 return `${text}\n\n${[settings?.signature||workshop,settings?.contact_phone,settings?.address].filter(Boolean).join('\n')}`;
}
// Whitelist, never serialize a detail, payment entry or catalog snapshot to a customer.
export function customerSummary(workshop:string,detail:JobDetail,items:JobItem[],payments:PaymentSummary,delivery?:{job_id:string;job_version:number;delivered_on:string|null}):string {
 const {job,customer,vehicle}=detail;
 if(payments.business_id!==job.business_id||payments.job_id!==job.id||payments.job_version!==job.version||items.some(i=>i.business_id!==job.business_id||i.job_id!==job.id))throw new ItemError('INVALID_DATA');
 const totals=itemTotals(items);
 if(payments.item_count!==items.length||payments.total_registered_cents!==totals.total||payments.unpriced_count!==totals.pending)throw new ItemError('INVALID_DATA');
 if(delivery&&(delivery.job_id!==job.id||delivery.job_version!==job.version||delivery.delivered_on!==null&&(!isCalendarDate(delivery.delivered_on)||job.status!=='delivered')))throw new ItemError('INVALID_DATA');
 const status={new:'Recibido',in_progress:'En proceso',blocked:'Detenido',completed:'Terminado',delivered:'Entregado',cancelled:'Cancelado'};
 const lines=[workshop,`Cliente: ${customer.name}`,`${assetLabel(vehicle)}: ${vehicle.description}`,vehicle.plate?`Placa: ${vehicle.plate}`:'',vehicle.serial_number?`Serie: ${vehicle.serial_number}`:'',`Estado: ${status[job.status]}`,job.planned_delivery_date?`Entrega estimada: ${job.planned_delivery_date} (sujeta a confirmación)`:'','', 'Conceptos registrados:'];
 for(const i of items){
  const total=lineTotal(i),pending=i.kind==='service'&&i.service_status!=='performed'||i.kind==='material'&&i.material_status!=='used';
  lines.push(`• ${i.name} · ${i.quantity_milli/1000} ${i.unit} · ${pending?'Pendiente de realizar / utilizar':'Realizado / utilizado'} · ${total===null?'Precio pendiente':money(total)}`);
 }
 if(!items.length)lines.push('Sin conceptos registrados.');
 const balance=paymentBalance(payments);
 lines.push('',`${payments.unpriced_count?'Subtotal con precios registrados':'Total registrado'}: ${money(payments.total_registered_cents)}`,`Abonos netos: ${money(payments.paid_cents)}`,balance.balance===null?'Saldo sin determinar: faltan conceptos o precios.':`${balance.balance<0?'Saldo a favor':'Saldo pendiente'}: ${money(Math.abs(balance.balance))}`);
 // Public warranty terms only. Do not copy catalog descriptions, purchase costs or internal notes.
 if(delivery){
  lines.push('','Garantías registradas:');
  const eligible=items.filter(i=>i.kind==='service'?i.service_status==='performed':i.material_status==='used');
  if(!eligible.length)lines.push('Sin servicios realizados ni insumos utilizados.');
  for(const i of eligible){
   const labor=i.kind==='service',start=labor?delivery.delivered_on:i.purchased_on;
   const end=start!==null&&i.warranty_months!==null&&i.warranty_months>0?addWarrantyMonths(start,i.warranty_months):null;
   lines.push(`• ${i.name} · ${labor?'Mano de obra · negocio':'Pieza · tienda'} · ${i.warranty_months===null?'Duración sin especificar':i.warranty_months+' meses registrados'}`,start?`Inicio: ${start}`:`Inicio pendiente: ${labor?'entrega efectiva':'fecha de compra'}`);
   if(end)lines.push(`Fin del plazo: ${end}`);
   if(!labor)lines.push(`Tienda: ${i.store_name??'Sin registrar'}`);
   if(i.warranty_coverage)lines.push(`Cobertura: ${i.warranty_coverage}`);
   if(i.warranty_exclusions)lines.push(`Exclusiones: ${i.warranty_exclusions}`);
  }
  lines.push('El plazo registrado no confirma que una reclamación esté cubierta. Su aplicación depende de las condiciones y la revisión correspondiente.');
 }
 lines.push('','Resumen informativo. No es factura ni comprobante de pago.');
 const result=lines.filter((l,i)=>l||i>0&&lines[i-1]).join('\n');
 if(result.length>400000)throw new ItemError('LIMIT_REACHED');return result;
}
