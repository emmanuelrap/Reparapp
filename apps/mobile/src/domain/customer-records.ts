import { ItemError, itemUuid } from './job-items';
export type RecordKind = 'customer' | 'vehicle';
export type RecordFields = { name:string; phone:string; address:string; description:string; brand:string; model:string; plate:string; serial_number?:string; internal_note:string };
export const recordKeys = ['name','phone','address','description','brand','model','plate','internal_note'] as const;
export type RecordRequest = { business_id:string; operation_key:string; kind:RecordKind; record_id:string; expected_version:number; fields:Record<string,string|null> };
export function recordFieldLimits(kind:RecordKind, includesSerial=false):Record<string,number> {
  return kind==='customer' ? {name:200,phone:40,address:500,internal_note:4000} : {description:200,brand:100,model:100,plate:30,internal_note:4000,...(includesSerial?{serial_number:100}:{})};
}
export function normalizeRecordRequest(input:RecordRequest):RecordRequest {
  if (!input || !['customer','vehicle'].includes(input.kind)) throw new ItemError('VALIDATION_ERROR');
  if(Object.keys(input).some(k=>!['business_id','operation_key','kind','record_id','expected_version','fields'].includes(k)))throw new ItemError('VALIDATION_ERROR');
  if (![input.business_id,input.operation_key,input.record_id].every(itemUuid)) throw new ItemError('VALIDATION_ERROR');
  if (!Number.isInteger(input.expected_version)||input.expected_version<1||input.expected_version>2147483646) throw new ItemError('VALIDATION_ERROR');
  if (!input.fields || typeof input.fields !== 'object' || Array.isArray(input.fields)) throw new ItemError('VALIDATION_ERROR');
  const lengths = recordFieldLimits(input.kind,'serial_number' in input.fields);
  if (!input.fields || Object.keys(input.fields).some(k=>!(k in lengths)) || Object.keys(lengths).some(k=>!(k in input.fields))) throw new ItemError('VALIDATION_ERROR');
  const fields:Record<string,string|null>={};
  for (const [key,max] of Object.entries(lengths)) {
    const raw=input.fields[key];
    if(raw!==null && typeof raw!=='string') throw new ItemError('VALIDATION_ERROR',key);
    const value=raw?.trim()||null;
    if ((value && Array.from(value).length>max) || (!value && ['name','description'].includes(key))) throw new ItemError('VALIDATION_ERROR',key);
    fields[key]=value;
  }
  return {business_id:input.business_id,operation_key:input.operation_key,kind:input.kind,record_id:input.record_id,expected_version:input.expected_version,fields};
}
export function recordError(error:unknown):string {
  const code=error instanceof ItemError?error.code:'';
  return ({SETUP_REQUIRED:'La edición de fichas aún no está habilitada. Conserva tu captura y contacta a soporte.',VERSION_CONFLICT:'La ficha cambió. Conserva tu captura y consulta los datos actuales antes de volver a guardar.',ACCESS_DENIED:'No tienes acceso activo a este taller.',SESSION_CHANGED:'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.',REFERENCE_UNAVAILABLE:'La ficha ya no está disponible en este taller.',STORAGE_ERROR:'No se pudo recuperar o guardar la captura local. Reintenta sin borrar los datos.',VALIDATION_ERROR:'Revisa los campos señalados.',INVALID_DATA:'No se pudo confirmar la respuesta. Conserva la captura y reintenta.'} as Record<string,string>)[code] ?? 'No se confirmó el guardado. Reintenta la misma operación sin cambiar los datos.';
}
