import {ItemError,itemUuid} from '../domain/job-items';
import {assetLabel} from '../domain/repair-sectors';
import {readCustomerSummary,type MessageScope} from './customer-message';
import {estimateText,type JobEstimates} from './job-estimates';
import type {WorkshopReader} from './workshop-read';
export type CustomerDocument={kind:'recepcion'|'presupuesto'|'entrega'|'reporte';title:string;text:string};
export async function readJobDocument(reader:WorkshopReader,estimates:JobEstimates|undefined,scope:MessageScope,workshop:string,kind:'recepcion'|'entrega'|'presupuesto',signal:AbortSignal,estimateId?:string):Promise<CustomerDocument>{
 if(![scope.actorId,scope.businessId,scope.jobId].every(itemUuid))throw new ItemError('ACCESS_DENIED');
 if(kind==='presupuesto'){
  if(!estimates||!itemUuid(estimateId))throw new ItemError('INVALID_DATA');
  const entry=(await estimates.read(scope,signal)).find(e=>e.id===estimateId);
  if(!entry)throw new ItemError('REFERENCE_UNAVAILABLE');
  // Immutable estimate fields only; response notes remain private.
  return {kind,title:`Presupuesto - versión ${entry.revision}`,text:`${workshop}\nReferencia: ${scope.jobId}\n\n${estimateText(entry)}`};
 }
 const snapshot=await readCustomerSummary(reader,scope,workshop,signal),d=snapshot.detail;
 if(kind==='entrega'){
  if(d.job.status!=='delivered'||!snapshot.followup.delivered_on)throw new ItemError('DELIVERY_REQUIRED');
  return {kind,title:'Constancia de entrega',text:`Referencia: ${d.job.id}\nEntrega registrada: ${snapshot.followup.delivered_on}\n\n${snapshot.text}`};
 }
 // Current client/asset identity, original receipt date and reported reason; not a frozen signed receipt.
 return {kind,title:'Constancia de recepción',text:[workshop,`Referencia: ${d.job.id}`,`Recibido: ${d.job.created_at}`,`Cliente: ${d.customer.name}`,`${assetLabel(d.vehicle)}: ${d.vehicle.description}`,d.vehicle.plate?`Placa: ${d.vehicle.plate}`:'',d.vehicle.serial_number?`Serie: ${d.vehicle.serial_number}`:'',`Motivo reportado: ${d.job.intake_reason}`,'','Copia informativa con los datos actuales de la ficha. No es firma de aceptación, factura ni comprobante de pago.'].filter(Boolean).join('\n')};
}
