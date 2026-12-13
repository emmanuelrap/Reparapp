import {ItemError,itemUuid} from './job-items';
import {decodeMediaEntry,type MediaEntry} from './job-media';
export type CoverScope={actorId:string;businessId:string;vehicleId:string};
export type VehicleCover={business_id:string;vehicle_id:string;version:number;media:MediaEntry|null};
export type CoverRequest={business_id:string;vehicle_id:string;operation_key:string;media_id:string|null;expected_version:number};
export function normalizeCover(r:CoverRequest):CoverRequest{
 if(!r||Object.keys(r).some(k=>!['business_id','vehicle_id','operation_key','media_id','expected_version'].includes(k))||![r.business_id,r.vehicle_id,r.operation_key].every(itemUuid)||r.media_id!==null&&!itemUuid(r.media_id)||!Number.isInteger(r.expected_version)||r.expected_version<0||r.expected_version>2147483646)throw new ItemError('VALIDATION_ERROR');
 return{business_id:r.business_id,vehicle_id:r.vehicle_id,operation_key:r.operation_key,media_id:r.media_id,expected_version:r.expected_version};
}
export function decodeCover(raw:unknown,businessId:string,actorId:string):VehicleCover{
 const c=raw as VehicleCover;
 if(!c||c.business_id!==businessId||!itemUuid(c.vehicle_id)||!Number.isInteger(c.version)||c.version<0)throw new ItemError('INVALID_DATA');
 let media:MediaEntry|null=null;
 if(c.media!==null){if(!itemUuid(c.media?.job_id))throw new ItemError('INVALID_DATA');media=decodeMediaEntry(c.media,{businessId,actorId,jobId:c.media.job_id});if(media.kind!=='photo'||media.state!=='ready'||c.version===0)throw new ItemError('INVALID_DATA');}
 return{business_id:businessId,vehicle_id:c.vehicle_id,version:c.version,media};
}
export function coverMessage(e:unknown){return ({SETUP_REQUIRED:'La foto principal aún no está habilitada. Si tienes una selección pendiente, consérvala y contacta a soporte.',ACCESS_DENIED:'No tienes acceso activo a este taller.',REFERENCE_UNAVAILABLE:'El vehículo o la foto ya no están disponibles.',VERSION_CONFLICT:'Otra persona cambió la foto principal. Actualiza y elige de nuevo.',STORAGE_ERROR:'No se pudo recuperar la selección local. Reintenta sin borrar los datos.',INVALID_DATA:'No se pudo confirmar la respuesta de la foto. Conserva la selección.'} as Record<string,string>)[e instanceof ItemError?e.code:'']??'No se confirmó el cambio de foto. Reintenta la misma selección.';}
export function coverReadMessage(e:unknown){return ({SETUP_REQUIRED:'La consulta de fotos aún no está disponible. Contacta a soporte.',ACCESS_DENIED:'No tienes acceso activo a este taller.',REFERENCE_UNAVAILABLE:'La ficha o la foto ya no están disponibles.',INVALID_DATA:'No se pudieron interpretar las fotos. Vuelve a consultar.'} as Record<string,string>)[e instanceof ItemError?e.code:'']??'No se pudieron consultar las fotos. Reintenta.';}
