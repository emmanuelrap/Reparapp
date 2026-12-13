import { ItemError, itemUuid, normalizeItem, itemRequest, emptyItem, applyServiceTemplate, type ServiceTemplate, type JobItem, type ItemFields } from './job-items';
export type ServiceEditRequest = { business_id: string; job_id: string; item_id: string; operation_key: string; expected_item_version: number;
 name: string; description: string | null; note: string | null; unit_price_cents: number | null; warranty_months: number | null;
 warranty_coverage: string | null; warranty_exclusions: string | null; service_status: 'requested' | 'performed'; service_template_id?: string | null };
export function normalizeServiceEdit(input: unknown): ServiceEditRequest {
 if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ItemError('VALIDATION_ERROR');
 const r=input as Record<string,unknown>;
 const allowed=['business_id','job_id','item_id','operation_key','expected_item_version','name','description','note','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions','service_status','service_template_id'];
 if(Object.keys(r).some(k=>!allowed.includes(k)) || !itemUuid(r.item_id) || !Number.isInteger(r.expected_item_version) || (r.expected_item_version as number)<1 || (r.expected_item_version as number)>2147483646 || !['requested','performed'].includes(r.service_status as string)) throw new ItemError('VALIDATION_ERROR');
 if ('service_template_id' in r && r.service_template_id !== null && !itemUuid(r.service_template_id)) throw new ItemError('VALIDATION_ERROR','service_template_id');
 const {item_id,expected_item_version,service_status,...fields}=r;
 const normalized=normalizeItem({...fields,kind:'service',quantity_milli:1000,unit:'servicio'});
 return {business_id:normalized.business_id,job_id:normalized.job_id,operation_key:normalized.operation_key,item_id:(item_id as string).toLowerCase(),expected_item_version:expected_item_version as number,
 name:normalized.name,description:normalized.description,note:normalized.note,unit_price_cents:normalized.unit_price_cents,warranty_months:normalized.warranty_months,warranty_coverage:normalized.warranty_coverage,warranty_exclusions:normalized.warranty_exclusions,service_status:service_status as ServiceEditRequest['service_status'],
 ...('service_template_id' in r ? {service_template_id: typeof r.service_template_id === 'string' ? r.service_template_id.toLowerCase() : null} : {})};
}
export type ServiceEditFields = Pick<ItemFields,'name'|'description'|'note'|'price'|'warrantyMonths'|'coverage'|'exclusions'> & {templateId?: string};
export function selectServiceEditTemplate(fields: ServiceEditFields, template: ServiceTemplate, businessId: string): ServiceEditFields {
 if (template.business_id !== businessId || !itemUuid(template.id)) throw new ItemError('ACCESS_DENIED');
 const copy = applyServiceTemplate({...emptyItem('service'), ...fields}, template);
 return {...fields, templateId: copy.templateId, name: copy.name, description: copy.description, price: copy.price,
  warrantyMonths: copy.warrantyMonths, coverage: copy.coverage, exclusions: copy.exclusions};
}
export function fieldsFromService(item: JobItem): ServiceEditFields {return {name:item.name,description:item.description??'',note:item.note??'',price:item.unit_price_cents===null?'':String(item.unit_price_cents/100),warrantyMonths:item.warranty_months===null?'':String(item.warranty_months),coverage:item.warranty_coverage??'',exclusions:item.warranty_exclusions??''};}
export function serviceEditRequest(fields: ServiceEditFields, base: Pick<ServiceEditRequest,'business_id'|'job_id'|'item_id'|'operation_key'|'expected_item_version'|'service_status'>) {
 const item=itemRequest({...emptyItem('service'),...fields},base.business_id,base.job_id,base.operation_key);
 return normalizeServiceEdit({...base,name:item.name,description:item.description,note:item.note,unit_price_cents:item.unit_price_cents,warranty_months:item.warranty_months,warranty_coverage:item.warranty_coverage,warranty_exclusions:item.warranty_exclusions,
  ...(fields.templateId !== undefined ? {service_template_id: fields.templateId || null} : {})});
}
