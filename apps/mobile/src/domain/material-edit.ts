import { emptyItem, itemRequest, itemUuid, normalizeItem, decimalText, ItemError, itemErrorMessage, type ItemFields, type ItemRequest, type JobItem } from './job-items';

export type MaterialEditFields = Omit<ItemFields, 'kind' | 'templateId' | 'saveTemplate'>;
export type MaterialSnapshot = Omit<ItemRequest, 'business_id' | 'job_id' | 'operation_key' | 'kind' | 'service_template_id' | 'save_template'>;
export type MaterialEditRequest = MaterialSnapshot & {
  business_id: string; job_id: string; item_id: string; operation_key: string; expected_item_version: number;
};
export const materialSnapshotKeys = ['name','description','note','quantity_milli','unit','unit_price_cents','purchase_cost_cents',
  'supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'] as const;

export function normalizeMaterialEdit(input: unknown): MaterialEditRequest {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ItemError('VALIDATION_ERROR');
  const r = input as Record<string, unknown>;
  const allowed = [...materialSnapshotKeys, 'business_id','job_id','item_id','operation_key','expected_item_version'];
  if (Object.keys(r).some(k => !allowed.includes(k)) || !itemUuid(r.item_id) || !Number.isInteger(r.expected_item_version)
    || (r.expected_item_version as number) < 1 || (r.expected_item_version as number) > 2147483646) throw new ItemError('VALIDATION_ERROR');
  const { item_id, expected_item_version, ...fields } = r;
  const { kind, service_template_id, save_template, ...normalized } = normalizeItem({...fields, kind:'material'});
  if (normalized.purchased_on?.startsWith('0000-')) throw new ItemError('VALIDATION_ERROR','purchased_on');
  return {...normalized, item_id: (item_id as string).toLowerCase(), expected_item_version: expected_item_version as number};
}
export function materialSnapshot(r: MaterialEditRequest): MaterialSnapshot {
  const { business_id, job_id, item_id, operation_key, expected_item_version, ...snapshot } = r;
  return snapshot;
}
export function fieldsFromMaterial(item: JobItem): MaterialEditFields {
  if (item.kind !== 'material') throw new ItemError('VALIDATION_ERROR');
  return {name:item.name, description:item.description ?? '', note:item.note ?? '', quantity:decimalText(item.quantity_milli,3), unit:item.unit,
    price:decimalText(item.unit_price_cents,2), cost:decimalText(item.purchase_cost_cents,2), suppliedBy:item.supplied_by!, materialStatus:item.material_status!,
    store:item.store_name ?? '', purchasedOn:item.purchased_on ?? '', warrantyMonths:decimalText(item.warranty_months,0),
    coverage:item.warranty_coverage ?? '', exclusions:item.warranty_exclusions ?? ''};
}
export function materialEditRequest(fields: MaterialEditFields, base: Pick<MaterialEditRequest,'business_id'|'job_id'|'item_id'|'operation_key'|'expected_item_version'>) {
  const {kind, service_template_id, save_template, ...item} = itemRequest({...emptyItem('material'), ...fields},base.business_id,base.job_id,base.operation_key);
  return normalizeMaterialEdit({...item, item_id:base.item_id, expected_item_version:base.expected_item_version});
}
export function materialEditErrorMessage(error: unknown): string {
  if (error instanceof ItemError) {
    if (error.code === 'SETUP_REQUIRED') return 'La edición de insumos aún no está habilitada. Conserva tu borrador y contacta a soporte.';
    if (error.code === 'VERSION_CONFLICT') return 'Otra persona modificó este insumo. Revisa los datos actuales antes de guardar.';
    if (error.code === 'JOB_CLOSED') return 'El trabajo está entregado o cancelado. Sus insumos se conservan para consulta.';
    if (error.code === 'REFERENCE_UNAVAILABLE') return 'El insumo o el trabajo ya no están disponibles en este taller.';
    if (error.code === 'STORAGE_ERROR') return 'No se pudo guardar o recuperar la edición local. Reintenta sin borrar los datos.';
    if (error.code === 'ACCESS_DENIED') return 'No tienes permiso para editar insumos en este taller.';
    if (error.code === 'AUTH_REQUIRED') return 'Inicia sesión para continuar.';
    if (error.code === 'SESSION_CHANGED') return itemErrorMessage(error);
    if (error.code === 'LIMIT_REACHED') return 'Se alcanzó el límite de historial de este trabajo.';
    if (error.code === 'IDEMPOTENCY_CONFLICT' || error.code === 'INVALID_DATA') return 'No se pudo confirmar esta edición. Conserva el borrador y consulta al administrador.';
  }
  return 'No se confirmó el guardado. Conserva la edición y reintenta los mismos datos.';
}
