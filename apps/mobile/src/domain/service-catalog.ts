import { ItemError, itemUuid, emptyItem, itemRequest, normalizeItem, decimalText, type ServiceTemplate } from './job-items';
export type CatalogScope={actorId:string;businessId:string};
export type CatalogFields={name:string;description:string;price:string;warrantyMonths:string;coverage:string;exclusions:string};
export type CatalogEntry=ServiceTemplate&{catalog_version:number;is_archived:boolean};
export type CatalogAction='create'|'update'|'archive'|'restore';
export const catalogKeys=['name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions'] as const;
export type CatalogSnapshot=Pick<ServiceTemplate,typeof catalogKeys[number]>;
export type CatalogRequest={business_id:string;operation_key:string;action:CatalogAction;template_id:string|null;expected_version:number|null}&Partial<CatalogSnapshot>;
export const emptyCatalogFields=():CatalogFields=>({name:'',description:'',price:'',warrantyMonths:'',coverage:'',exclusions:''});
export function catalogFields(t:ServiceTemplate):CatalogFields{return {name:t.name,description:t.description??'',price:decimalText(t.unit_price_cents,2),warrantyMonths:decimalText(t.warranty_months,0),coverage:t.warranty_coverage??'',exclusions:t.warranty_exclusions??''};}
export function catalogSnapshot(r:CatalogSnapshot):CatalogSnapshot{return Object.fromEntries(catalogKeys.map(k=>[k,r[k]])) as CatalogSnapshot;}
export function normalizeCatalogRequest(value:unknown):CatalogRequest{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new ItemError('VALIDATION_ERROR','request');
 const r=value as Record<string,unknown>;
 if(!itemUuid(r.business_id)||!itemUuid(r.operation_key)||!['create','update','archive','restore'].includes(r.action as string))throw new ItemError('VALIDATION_ERROR','request');
 const editing=r.action==='create'||r.action==='update';const allowed=['business_id','operation_key','action','template_id','expected_version',...(editing?catalogKeys:[])];
 if(Object.keys(r).some(k=>!allowed.includes(k)))throw new ItemError('VALIDATION_ERROR','request');
 if(r.action==='create'?(r.template_id!==null||r.expected_version!==null):(!itemUuid(r.template_id)||!Number.isSafeInteger(r.expected_version)||(r.expected_version as number)<1||(r.expected_version as number)>2147483646))throw new ItemError('VALIDATION_ERROR','request');
 const identity={business_id:r.business_id,operation_key:r.operation_key,action:r.action,template_id:r.template_id,expected_version:r.expected_version} as CatalogRequest;
 if(!editing)return identity;
 if(catalogKeys.some(k=>!Object.hasOwn(r,k)||r[k]===undefined))throw new ItemError('VALIDATION_ERROR','request');
 const normalized=normalizeItem({...catalogSnapshot(r as unknown as CatalogSnapshot),business_id:r.business_id,job_id:r.operation_key,operation_key:r.operation_key,kind:'service',quantity_milli:1000,unit:'servicio'});
 return {...identity,...catalogSnapshot(normalized)};
}
export function catalogRequest(fields:CatalogFields,scope:CatalogScope,action:CatalogAction,id:string|null,version:number|null,op:string):CatalogRequest{
 const identity={business_id:scope.businessId,operation_key:op,action,template_id:id,expected_version:version};
 if(action==='archive'||action==='restore')return normalizeCatalogRequest(identity);
 const item=itemRequest({...emptyItem('service'),...fields},scope.businessId,op,op);
 return normalizeCatalogRequest({...identity,...catalogSnapshot(item)});
}
export function decodeCatalogEntry(value:unknown,businessId:string):CatalogEntry{
 try{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error();const r=value as Record<string,unknown>;
  if(!itemUuid(r.id)||r.business_id!==businessId||typeof r.is_archived!=='boolean'||!Number.isSafeInteger(r.catalog_version)||(r.catalog_version as number)<1||(r.catalog_version as number)>2147483647)throw Error();
  const normalized=normalizeCatalogRequest({...catalogSnapshot(r as unknown as CatalogSnapshot),business_id:businessId,operation_key:r.id,action:'create',template_id:null,expected_version:null});
  return {id:r.id,business_id:businessId,catalog_version:r.catalog_version as number,is_archived:r.is_archived,...catalogSnapshot(normalized as CatalogSnapshot)};
 }catch{throw new ItemError('INVALID_DATA');}
}
export function catalogErrorMessage(e:unknown):string{
 if(!(e instanceof ItemError))return 'No se confirmó la operación. Conserva la captura y reintenta los mismos datos.';
 return ({SETUP_REQUIRED:'El catálogo de servicios aún no está habilitado. Si tienes una captura, consérvala y contacta a soporte.',AUTH_REQUIRED:'Inicia sesión para continuar.',SESSION_CHANGED:'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.',ACCESS_DENIED:'Solo el propietario puede administrar el catálogo de este taller.',REFERENCE_UNAVAILABLE:'El servicio ya no está disponible en este taller. Actualiza el catálogo.',VERSION_CONFLICT:'Otra persona modificó este servicio. Actualiza el catálogo y revisa sus datos actuales.',VALIDATION_ERROR:'Revisa los campos del servicio antes de guardar.',LIMIT_REACHED:'Se alcanzó el límite de 500 servicios, incluidos los archivados.',IDEMPOTENCY_CONFLICT:'Esta intención contiene otros datos. Conserva la captura y consulta al administrador.',STORAGE_ERROR:'No se pudo guardar o recuperar el borrador. Reintenta sin borrar la captura.',INVALID_DATA:'No se confirmó una respuesta válida para este servicio. Conserva la intención y reintenta.',UNAVAILABLE:'No se pudo consultar el catálogo. Revisa tu conexión y actualiza.'} as Record<string,string>)[e.code]??'No se confirmó la operación. Conserva la captura y reintenta los mismos datos.';
}
