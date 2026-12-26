import {ItemError,itemUuid,emptyItem,itemRequest,normalizeItem,decimalText,type ItemFields} from './job-items';
import {type CatalogAction,type CatalogScope} from './service-catalog';
export type {CatalogAction,CatalogScope};
export type SupplyKind='store'|'material';
export type SupplyFields={name:string;description:string;price:string;cost:string;unit:string;storeId:string;phone:string;address:string;warrantyMonths:string;coverage:string;exclusions:string};
export const supplyKeys=['name','description','unit_price_cents','purchase_cost_cents','unit','store_id','phone','address','warranty_months','warranty_coverage','warranty_exclusions'] as const;
export type SupplySnapshot={name:string;description:string|null;unit_price_cents:number|null;purchase_cost_cents:number|null;unit:string|null;store_id:string|null;phone:string|null;address:string|null;warranty_months:number|null;warranty_coverage:string|null;warranty_exclusions:string|null};
export type SupplyEntry=SupplySnapshot&{id:string;business_id:string;kind:SupplyKind;catalog_version:number;is_archived:boolean};
export type SupplyRequest={business_id:string;operation_key:string;kind:SupplyKind;action:CatalogAction;template_id:string|null;expected_version:number|null}&Partial<SupplySnapshot>;
export const emptySupplyFields=():SupplyFields=>({name:'',description:'',price:'',cost:'',unit:'pieza',storeId:'',phone:'',address:'',warrantyMonths:'',coverage:'',exclusions:''});
export const supplySnapshot=(r:SupplySnapshot):SupplySnapshot=>Object.fromEntries(supplyKeys.map(k=>[k,r[k]])) as SupplySnapshot;
function text(v:unknown,field:string,max:number):string|null{if(v===null)return null;if(typeof v!=='string'||Array.from(v.trim()).length>max)throw new ItemError('VALIDATION_ERROR',field);return v.trim()||null;}
export function normalizeSupplyRequest(value:unknown):SupplyRequest{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new ItemError('VALIDATION_ERROR','request');const r=value as Record<string,unknown>;
 if(!itemUuid(r.business_id)||!itemUuid(r.operation_key)||!['store','material'].includes(r.kind as string)||!['create','update','archive','restore'].includes(r.action as string))throw new ItemError('VALIDATION_ERROR','request');
 const editing=r.action==='create'||r.action==='update';const allowed=['business_id','operation_key','kind','action','template_id','expected_version',...(editing?supplyKeys:[])];
 if(Object.keys(r).some(k=>!allowed.includes(k))||(r.action==='create'?(r.template_id!==null||r.expected_version!==null):(!itemUuid(r.template_id)||!Number.isSafeInteger(r.expected_version)||(r.expected_version as number)<1||(r.expected_version as number)>2147483646)))throw new ItemError('VALIDATION_ERROR','request');
 const identity={business_id:r.business_id,operation_key:r.operation_key,kind:r.kind,action:r.action,template_id:r.template_id,expected_version:r.expected_version} as SupplyRequest;if(!editing)return identity;
 if(supplyKeys.some(k=>!Object.hasOwn(r,k)||r[k]===undefined))throw new ItemError('VALIDATION_ERROR','request');
 if(r.store_id!==null&&!itemUuid(r.store_id))throw new ItemError('VALIDATION_ERROR','store_id');
 if(r.kind==='store'&&['unit','unit_price_cents','purchase_cost_cents','store_id','warranty_months','warranty_coverage','warranty_exclusions'].some(k=>r[k]!==null)||r.kind==='material'&&(r.phone!==null||r.address!==null))throw new ItemError('VALIDATION_ERROR','request');
 const item=normalizeItem({...Object.fromEntries(['name','description','unit_price_cents','purchase_cost_cents','warranty_months','warranty_coverage','warranty_exclusions'].map(k=>[k,r[k]])),business_id:r.business_id,job_id:r.operation_key,operation_key:r.operation_key,kind:r.kind==='store'?'service':'material',quantity_milli:1000,unit:r.kind==='store'?'servicio':r.unit,supplied_by:r.kind==='material'?'workshop':null,material_status:r.kind==='material'?'pending':null});
 return {...identity,name:item.name,description:item.description,unit:r.kind==='store'?null:item.unit,unit_price_cents:item.unit_price_cents,purchase_cost_cents:item.purchase_cost_cents,store_id:r.store_id as string|null,phone:text(r.phone,'phone',40),address:text(r.address,'address',500),warranty_months:item.warranty_months,warranty_coverage:item.warranty_coverage,warranty_exclusions:item.warranty_exclusions};
}
export function supplyRequest(fields:SupplyFields,scope:CatalogScope,kind:SupplyKind,action:CatalogAction,id:string|null,version:number|null,op:string):SupplyRequest{
 const identity={business_id:scope.businessId,operation_key:op,kind,action,template_id:id,expected_version:version};if(action==='archive'||action==='restore')return normalizeSupplyRequest(identity);
 const item=itemRequest({...emptyItem(kind==='store'?'service':'material'),...fields,price:kind==='store'?'':fields.price,cost:kind==='store'?'':fields.cost,warrantyMonths:kind==='store'?'':fields.warrantyMonths,coverage:kind==='store'?'':fields.coverage,exclusions:kind==='store'?'':fields.exclusions},scope.businessId,op,op);
 return normalizeSupplyRequest({...identity,name:item.name,description:item.description,unit:kind==='store'?null:item.unit,unit_price_cents:item.unit_price_cents,purchase_cost_cents:item.purchase_cost_cents,store_id:kind==='store'?null:fields.storeId||null,phone:kind==='store'?fields.phone.trim()||null:null,address:kind==='store'?fields.address.trim()||null:null,warranty_months:item.warranty_months,warranty_coverage:item.warranty_coverage,warranty_exclusions:item.warranty_exclusions});
}
export function supplyFields(t:SupplyEntry):SupplyFields{return {name:t.name,description:t.description??'',price:decimalText(t.unit_price_cents,2),cost:decimalText(t.purchase_cost_cents,2),unit:t.unit??'pieza',storeId:t.store_id??'',phone:t.phone??'',address:t.address??'',warrantyMonths:decimalText(t.warranty_months,0),coverage:t.warranty_coverage??'',exclusions:t.warranty_exclusions??''};}
export function decodeSupplyEntry(value:unknown,businessId:string):SupplyEntry{
 try{if(!value||typeof value!=='object'||Array.isArray(value))throw Error();const r=value as SupplyEntry;
 if(!itemUuid(r.id)||r.business_id!==businessId||typeof r.is_archived!=='boolean'||!Number.isSafeInteger(r.catalog_version)||r.catalog_version<1||r.catalog_version>2147483647)throw Error();
 const normalized=normalizeSupplyRequest({...supplySnapshot(r),business_id:businessId,operation_key:r.id,kind:r.kind,action:'create',template_id:null,expected_version:null});
 return {id:r.id,business_id:businessId,kind:r.kind,catalog_version:r.catalog_version,is_archived:r.is_archived,...supplySnapshot(normalized as SupplySnapshot)};
 }catch{throw new ItemError('INVALID_DATA');}
}
export function currentSupplySelection(selected:SupplyEntry|null,entries:SupplyEntry[]):SupplyEntry|null{
 if(!selected||selected.is_archived)return null;
 return entries.find(t=>t.id===selected.id&&t.business_id===selected.business_id&&t.kind===selected.kind
  &&!t.is_archived&&t.catalog_version===selected.catalog_version)??null;
}
export function applySupplyTemplate(fields:ItemFields,entry:SupplyEntry,entries:SupplyEntry[]):ItemFields{
 if(fields.kind!=='material'||entry.kind!=='material'||entry.is_archived)throw new ItemError('REFERENCE_UNAVAILABLE');
 const shop=entries.find(t=>t.id===entry.store_id&&t.business_id===entry.business_id&&t.kind==='store'&&!t.is_archived);
 return {...fields,name:entry.name,description:entry.description??'',unit:entry.unit!,price:decimalText(entry.unit_price_cents,2),cost:decimalText(entry.purchase_cost_cents,2),store:shop?.name??'',warrantyMonths:decimalText(entry.warranty_months,0),coverage:entry.warranty_coverage??'',exclusions:entry.warranty_exclusions??''};
}
export function supplyErrorMessage(e:unknown):string{
 if(!(e instanceof ItemError))return 'No se confirmó la operación. Conserva el borrador y reintenta los mismos datos.';
 return ({SETUP_REQUIRED:'Los catálogos de tiendas y refacciones aún no están habilitados. Si tienes un borrador, consérvala y contacta a soporte.',AUTH_REQUIRED:'Inicia sesión para continuar.',SESSION_CHANGED:'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.',ACCESS_DENIED:'No tienes permiso para esta operación en el taller.',REFERENCE_UNAVAILABLE:'La ficha o tienda ya no está disponible. Actualiza el catálogo y revisa la selección.',VERSION_CONFLICT:'Otra persona modificó esta ficha. Actualiza y revisa sus datos actuales.',VALIDATION_ERROR:'Revisa los campos de la ficha.',LIMIT_REACHED:'Se alcanzó el límite de 500 fichas por catálogo, incluidos los archivados.',IDEMPOTENCY_CONFLICT:'Ese guardado contiene otros datos. Conserva el borrador.',STORAGE_ERROR:'No se pudo recuperar o guardar el borrador. Reintenta sin borrar el borrador.',INVALID_DATA:'No se confirmó una respuesta válida. Conserva los datos y reintenta.',UNAVAILABLE:'No se pudo consultar el catálogo. Revisa tu conexión y actualiza.'} as Record<string,string>)[e.code]??'No se confirmó la operación. Conserva el borrador y reintenta.';
}
