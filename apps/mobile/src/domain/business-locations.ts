import {ItemError,itemUuid} from './job-items';
import {isRepairSector,type RepairSector} from './repair-sectors';
export type LocationRequest={business_id:string;operation_key:string}&({action:'create';name:string;timezone:string;sector:RepairSector}|{action:'link';target_business_id:string;confirm_same_company:true}|{action:'close'|'reopen';target_business_id:string;expected_version:number;confirm:true});
export type LocationRow={id:string;name:string;timezone:string;sector:RepairSector;workers:number;accessible?:boolean};
export type LocationCapacity={plan_code:'personal'|'business'|'enterprise'|'locations';period_end:string;max_locations:number;max_workers_per_location:number};
export type LocationSnapshot={business_id:string;account_id:string|null;server_now:string;subscription:LocationCapacity|null;locations:LocationRow[];candidates:LocationRow[];used_locations:number};
export type LocationResult={business_id:string;location_id:string;account_id:string;action:LocationRequest['action'];operation_key:string;version?:number;closed_at?:string|null};
export type LifecycleRow={id:string;name:string;closed_at:string|null;version:number};
export type LifecycleSnapshot={business_id:string;account_id:string|null;locations:LifecycleRow[]};
const invalid=():never=>{throw new ItemError('INVALID_DATA');};
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
const id=(v:unknown)=>itemUuid(v)?v as string:invalid();
const text=(v:unknown,max:number)=>typeof v==='string'&&v.trim()&&v===v.trim()&&Array.from(v).length<=max?v:invalid();
const integer=(v:unknown,min=0)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min?v:invalid();
const stamp=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?v:invalid();
export function normalizeLocationRequest(input:LocationRequest):LocationRequest{
 const r=object(input);if(!itemUuid(r.business_id)||!itemUuid(r.operation_key))throw new ItemError('VALIDATION_ERROR');
 const core={business_id:r.business_id as string,operation_key:r.operation_key as string};
 if(r.action==='close'||r.action==='reopen'){
  if(Object.keys(r).length!==6||!itemUuid(r.target_business_id)||r.target_business_id===r.business_id||r.confirm!==true||typeof r.expected_version!=='number'||!Number.isSafeInteger(r.expected_version)||r.expected_version<1||r.expected_version>999999999)throw new ItemError('VALIDATION_ERROR');
  return {...core,action:r.action,target_business_id:r.target_business_id as string,expected_version:r.expected_version,confirm:true};
 }
 if(r.action==='link'){
  if(Object.keys(r).length!==5||!itemUuid(r.target_business_id)||r.target_business_id===r.business_id||r.confirm_same_company!==true)throw new ItemError('VALIDATION_ERROR');
  return {...core,action:'link',target_business_id:r.target_business_id as string,confirm_same_company:true};
 }
 if(r.action!=='create'||Object.keys(r).length!==6)throw new ItemError('VALIDATION_ERROR');
 if(typeof r.name!=='string'||!r.name.trim()||Array.from(r.name.trim()).length>200)throw new ItemError('VALIDATION_ERROR','name');
 if(!isRepairSector(r.sector))throw new ItemError('VALIDATION_ERROR','sector');
 if(typeof r.timezone!=='string'||Array.from(r.timezone.trim()).length>100)throw new ItemError('VALIDATION_ERROR','timezone');
 const timezone=r.timezone.trim();try{new Intl.DateTimeFormat('es-MX',{timeZone:timezone});}catch{throw new ItemError('VALIDATION_ERROR','timezone');}
 return {...core,action:'create',name:r.name.trim(),sector:r.sector,timezone};
}
export function decodeLocations(input:unknown,biz:string):LocationSnapshot{
 const r=object(input);if(r.business_id!==biz)invalid();const account=r.account_id===null?null:id(r.account_id);
 let capacity:LocationCapacity|null=null;
 if(r.subscription!==null){const s=object(r.subscription);if(s.account_id!==account||!['personal','business','enterprise','locations'].includes(s.plan_code as string))invalid();capacity={plan_code:s.plan_code as LocationCapacity['plan_code'],period_end:stamp(s.period_end),max_locations:integer(s.max_locations,1),max_workers_per_location:integer(s.max_workers_per_location)};}
 const rows=(v:unknown,linked:boolean)=>{
  if(!Array.isArray(v)||v.length>(linked?1000:51))invalid();
  const result=(v as unknown[]).map(x=>{const e=object(x);if(!isRepairSector(e.sector)||linked&&typeof e.accessible!=='boolean')invalid();const row={id:id(e.id),name:text(e.name,200),timezone:text(e.timezone,100),sector:e.sector as RepairSector,workers:integer(e.workers),...(linked?{accessible:e.accessible as boolean}:{})};try{new Intl.DateTimeFormat('es-MX',{timeZone:row.timezone});}catch{invalid();}return row;});
  if(new Set(result.map(x=>x.id)).size!==result.length)invalid();return result;
 };
 const locations=rows(r.locations,true),candidates=rows(r.candidates,false),used=integer(r.used_locations);
 if(used!==locations.length||!account&&(used!==0||capacity)||account&&!locations.some(x=>x.id===biz&&x.accessible)||candidates.some(x=>x.id===biz||locations.some(l=>l.id===x.id)))invalid();
 return {business_id:id(r.business_id),account_id:account,server_now:stamp(r.server_now),subscription:capacity,locations,candidates,used_locations:used};
}
export function decodeLocationResult(input:unknown,request:LocationRequest):LocationResult{
 const r=object(input),d=object(r.data);if(r.ok!==true||typeof r.replayed!=='boolean'||d.business_id!==request.business_id||d.operation_key!==request.operation_key||d.action!==request.action)invalid();
 const result={business_id:id(d.business_id),location_id:id(d.location_id),account_id:id(d.account_id),action:request.action,operation_key:id(d.operation_key)};
 if(result.location_id===request.business_id||request.action!=='create'&&result.location_id!==request.target_business_id)invalid();
 if(request.action==='close'||request.action==='reopen'){
  if(d.version!==request.expected_version+1||request.action==='reopen'&&d.closed_at!==null)invalid();
  return {...result,version:integer(d.version,1),closed_at:request.action==='close'?stamp(d.closed_at):null};
 }
 return result;
}
export function decodeLifecycle(input:unknown,biz:string):LifecycleSnapshot{
 const r=object(input);if(r.business_id!==biz||!Array.isArray(r.locations)||r.locations.length>1000)invalid();
 const account=r.account_id===null?null:id(r.account_id);
 const rows=(r.locations as unknown[]).map(x=>{const e=object(x);return {id:id(e.id),name:text(e.name,200),version:integer(e.version,1),closed_at:e.closed_at===null?null:stamp(e.closed_at)};});
 if(new Set(rows.map(x=>x.id)).size!==rows.length||!account&&rows.length||account&&!rows.some(x=>x.id===biz&&x.closed_at===null))invalid();
 return {business_id:biz,account_id:account,locations:rows};
}
const lifecycleErrors:Record<string,string>={LOCATION_CLOSED:'El local está cerrado; sus datos se conservan.',LOCATION_NOT_CLOSED:'El local ya está abierto. Actualiza antes de continuar.',LOCATION_HAS_PENDING_WORK:'Antes de cerrar, entrega o cancela los trabajos pendientes y resuelve las reclamaciones abiertas.',VERSION_CONFLICT:'El local cambió desde la consulta. Comprueba el intento o libera la solicitud y actualiza antes de otro cambio.'};
export function lifecycleError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'El cierre y la reapertura de locales todavía no están disponibles.':locationError(e);}
export function locationError(e:unknown){if(e instanceof ItemError&&lifecycleErrors[e.code])return lifecycleErrors[e.code];return e instanceof ItemError&&({ACCESS_DENIED:'Solo el propietario autorizado puede administrar estos locales.',SESSION_CHANGED:'La sesión cambió durante la operación. Conserva el intento y vuelve a entrar con la misma cuenta para comprobarlo.',SETUP_REQUIRED:'La administración de locales todavía no está disponible.',SUBSCRIPTION_REQUIRED:'Activa una suscripción antes de agregar locales.',SUBSCRIPTION_EXPIRED:'Renueva tu suscripción para agregar locales o activar trabajadores. Los datos actuales se conservan.',LOCATION_LIMIT_REACHED:'Ya utilizas todos los locales incluidos en tu plan.',WORKER_LIMIT_REACHED:'El equipo del local supera los lugares incluidos en tu plan.',LOCATION_ALREADY_LINKED:'Ese local ya tiene una suscripción. No se trasladará automáticamente.',EMAIL_UNCONFIRMED:'Confirma tu correo antes de crear un local.',IDEMPOTENCY_CONFLICT:'Este intento no coincide con el guardado. No crearemos otro automáticamente.',STORAGE_ERROR:'No pudimos recuperar o conservar el intento. Reintenta sin borrarlo.',VALIDATION_ERROR:'Revisa los campos señalados.',INVALID_DATA:'No se confirmó el local solicitado. Conservamos el intento para comprobarlo.'} as Record<string,string>)[e.code]||'No se confirmó el cambio. Conservamos el intento para reintentarlo sin duplicar locales.';}
export function locationReadError(e:unknown){
 if(e instanceof ItemError&&['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR'].includes(e.code))return locationError(e);
 return 'No pudimos consultar los locales. Vuelve a consultar para obtener información vigente.';
}
export function lifecycleReadError(e:unknown){
 if(e instanceof ItemError&&['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR'].includes(e.code))return lifecycleError(e);
 return 'No se pudo consultar el estado de los locales. Vuelve a consultar para obtener información vigente.';
}
