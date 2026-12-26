import {ItemError,itemUuid} from './job-items';
export const settingsLimits={contact_phone:40,address:500,signature:200,template_received:2000,template_progress:2000,template_blocked:2000,template_completed:2000} as const;
export type SettingsFields={ -readonly [K in keyof typeof settingsLimits]:string|null }&{include_summary_default:boolean};
export const defaultSettings=():SettingsFields=>({contact_phone:null,address:null,signature:null,template_received:null,template_progress:null,template_blocked:null,template_completed:null,include_summary_default:false});
export type BusinessSettings={business_id:string;name:string;timezone:string;currency:'MXN';version:number;fields:SettingsFields};
export type SettingsRequest={business_id:string;operation_key:string;expected_version:number;fields:SettingsFields};
export function normalizeSettingsFields(input:unknown,validateTokens=true):SettingsFields{
 const r=input as Record<string,unknown>;if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!Object.hasOwn(settingsLimits,k)&&k!=='include_summary_default'))throw new ItemError('VALIDATION_ERROR');
 const fields={} as SettingsFields;
 for(const [key,max] of Object.entries(settingsLimits)){
  const value=r[key];if(value!==null&&typeof value!=='string')throw new ItemError('VALIDATION_ERROR',key);
  const text=typeof value==='string'?value.trim():null;
  if(typeof value==='string'&&Array.from(value).length>max||validateTokens&&key.startsWith('template_')&&text&&/[{}]/.test(text.replace(/\{(cliente|vehiculo|taller)\}/g,'')))throw new ItemError('VALIDATION_ERROR',key);
  if(validateTokens&&key.startsWith('template_')&&text&&Array.from(text.replace(/\{(cliente|vehiculo|taller)\}/g,'x'.repeat(200))).length>3000)throw new ItemError('VALIDATION_ERROR',key);
  fields[key as keyof typeof settingsLimits]=text||null;
 }
 if(typeof r.include_summary_default!=='boolean')throw new ItemError('VALIDATION_ERROR','include_summary_default');fields.include_summary_default=r.include_summary_default;return fields;
}
export function normalizeSettings(input:unknown):SettingsRequest{
 const r=input as SettingsRequest;if(!r||Object.keys(r).some(k=>!['business_id','operation_key','expected_version','fields'].includes(k))||!itemUuid(r.business_id)||!itemUuid(r.operation_key)||!Number.isInteger(r.expected_version)||r.expected_version<0||r.expected_version>2147483646)throw new ItemError('VALIDATION_ERROR');
 return{business_id:r.business_id,operation_key:r.operation_key,expected_version:r.expected_version,fields:normalizeSettingsFields(r.fields)};
}
export function decodeSettings(input:unknown,businessId:string):BusinessSettings{
 const r=input as BusinessSettings;
 if(!r||r.business_id!==businessId||typeof r.name!=='string'||!r.name.trim()||Array.from(r.name).length>200||r.currency!=='MXN'||typeof r.timezone!=='string'||!Number.isInteger(r.version)||r.version<0||r.version>2147483647)throw new ItemError('INVALID_DATA');
 try{new Intl.DateTimeFormat('es-MX',{timeZone:r.timezone}).format();const fields=normalizeSettingsFields(r.fields);if(JSON.stringify(fields)!==JSON.stringify(Object.fromEntries([...Object.keys(settingsLimits),'include_summary_default'].map(k=>[k,r.fields[k as keyof SettingsFields]]))))throw Error();return{business_id:businessId,name:r.name,timezone:r.timezone,currency:r.currency,version:r.version,fields};}catch{throw new ItemError('INVALID_DATA');}
}
export function settingsError(e:unknown){
 const messages:Record<string,string>={SETUP_REQUIRED:'Los ajustes del negocio aún no están habilitados. Si tienes un borrador, consérvala y contacta a soporte.',ACCESS_DENIED:'Solo el propietario puede cambiar los ajustes. Comprueba tu acceso.',SESSION_CHANGED:'La sesión cambió y no se confirmó el guardado. Vuelve a la cuenta original y vuelve a intentarlo con los mismos datos.',AUTH_REQUIRED:'Inicia sesión para continuar.',VERSION_CONFLICT:'Los ajustes cambiaron. Vuelve y conserva el borrador para consultar los ajustes actuales, o descarta tu borrador en otras opciones de edición.',STORAGE_ERROR:'No se pudo conservar o recuperar el borrador. Reintenta sin borrar datos.',VALIDATION_ERROR:'Revisa los campos y las variables de las plantillas.'};
 return e instanceof ItemError&&messages[e.code]||'No se confirmó el guardado. Conserva el borrador y vuelve a intentarlo con los mismos datos.';
}
export function settingsReadError(e:unknown){
 if(e instanceof ItemError&&e.code==='ACCESS_DENIED')return 'No se pudo confirmar tu acceso a los ajustes de este negocio.';
 if(e instanceof ItemError&&['AUTH_REQUIRED','SETUP_REQUIRED','STORAGE_ERROR'].includes(e.code))return settingsError(e);
 return 'No pudimos consultar los ajustes. Vuelve a consultar para obtener información vigente.';
}
