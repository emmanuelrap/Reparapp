import {ItemError,itemUuid} from './job-items';
import {isRepairSector,type RepairSector} from './repair-sectors';
export type OwnerSetup={operation_key:string;name:string;username:string|null;business_name:string;sector:RepairSector;timezone:string;contact_phone?:string|null};
export type SectorChange={business_id:string;operation_key:string;expected_version:number;sector:RepairSector};
export type BusinessProfile={business_id:string;sector:RepairSector;version:number};
const text=(v:unknown,key:string,max:number,required=true)=>{if(v!==null&&typeof v!=='string')throw new ItemError('VALIDATION_ERROR',key);const s=(v as string|null)?.trim()||null;if(required&&!s||s&&Array.from(s).length>max)throw new ItemError('VALIDATION_ERROR',key);return s;};
export function normalizeOwnerSetup(r:OwnerSetup):OwnerSetup{
 if(!r||Object.keys(r).some(k=>!['operation_key','name','username','business_name','sector','timezone','contact_phone'].includes(k))||!itemUuid(r.operation_key))throw new ItemError('VALIDATION_ERROR');
 if(!isRepairSector(r.sector))throw new ItemError('VALIDATION_ERROR','sector');
 const name=text(r.name,'name',200)!,business_name=text(r.business_name,'business_name',200)!,username=text(r.username,'username',40,false);
 if(username&&!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username))throw new ItemError('VALIDATION_ERROR','username');
 const timezone=text(r.timezone,'timezone',100)!;try{new Intl.DateTimeFormat('es-MX',{timeZone:timezone});}catch{throw new ItemError('VALIDATION_ERROR','timezone');}
 const phone=r.contact_phone===undefined?undefined:text(r.contact_phone,'contact_phone',40,false);
 if(phone&&(!/^\+?[\d ().-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15))throw new ItemError('VALIDATION_ERROR','contact_phone');
 return {operation_key:r.operation_key,name,username,business_name,sector:r.sector,timezone,...(phone!==undefined?{contact_phone:phone}:{})};
}
export function normalizeSectorChange(r:SectorChange):SectorChange{
 if(!r||Object.keys(r).some(k=>!['business_id','operation_key','expected_version','sector'].includes(k))||![r.business_id,r.operation_key].every(itemUuid)||!Number.isInteger(r.expected_version)||r.expected_version<1||r.expected_version>2147483646||!isRepairSector(r.sector))throw new ItemError('VALIDATION_ERROR','sector');
 return {...r};
}
export function setupError(e:unknown){const code=e instanceof ItemError?e.code:'';return ({CONTACT_PENDING:'El negocio se creó, pero falta confirmar su teléfono. Reintenta: no se creará otro negocio. Si modificaste sus ajustes desde otra sesión, revisa el teléfono en Ajustes del negocio.',SETUP_REQUIRED:'La configuración del negocio aún no está disponible.',EMAIL_UNCONFIRMED:'Confirma tu correo e inicia sesión para continuar.',OWNER_EXISTS:'Ya tienes un negocio como propietario. Entra con tu cuenta; no se creará otro.',USERNAME_TAKEN:'Ese usuario ya está ocupado. Elige otro.',VERSION_CONFLICT:'Los ajustes cambiaron. Conserva tu selección y actualiza antes de guardar.',ACCESS_DENIED:'No tienes permiso para configurar este negocio.',SESSION_CHANGED:'La sesión cambió durante el guardado. Conserva el intento y vuelve a entrar con la misma cuenta para revisarlo.',STORAGE_ERROR:'No se pudo recuperar o guardar el borrador. Reintenta sin borrarla.',VALIDATION_ERROR:'Revisa los campos señalados.'} as Record<string,string>)[code]??'No se confirmó el guardado. Conservamos el intento; reintenta sin cambiar los datos.';}
