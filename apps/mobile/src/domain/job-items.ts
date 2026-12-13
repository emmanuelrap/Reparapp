export type ItemKind = 'service' | 'material';
export type ItemFields = { kind: ItemKind; templateId: string; saveTemplate: boolean; name: string; description: string;
  note: string; quantity: string; unit: string; price: string; cost: string; suppliedBy: 'workshop' | 'customer';
  materialStatus: 'pending' | 'acquired' | 'used'; store: string; purchasedOn: string;
  warrantyMonths: string; coverage: string; exclusions: string };
export const emptyItem = (kind: ItemKind, canCreateTemplate = false): ItemFields => ({ kind, templateId: '', saveTemplate: kind === 'service' && canCreateTemplate, name: '', description: '', note: '',
  quantity: '1', unit: kind === 'service' ? 'servicio' : 'pieza', price: '', cost: '', suppliedBy: 'workshop', materialStatus: 'pending',
  store: '', purchasedOn: '', warrantyMonths: '', coverage: '', exclusions: '' });
export class ItemError extends Error { constructor(public code: string, public field?: string) { super(code); } }
export const itemUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const invalid = (field: string): never => { throw new ItemError('VALIDATION_ERROR', field); };
function text(v: unknown, field: string, max: number, required = false): string | null {
  if (v === null || v === undefined) { if (required) invalid(field); return null; }
  if (typeof v !== 'string') invalid(field);
  const value = (v as string).trim(); if (Array.from(value).length > max || (required && !value)) invalid(field); return value || null;
}
export function scaledInput(value: string, scale: number, maximum: number, field: string, required = false): number | null {
  if (!value.trim()) { if (required) invalid(field); return null; }
  const parts = value.trim().replace(',', '.').split('.');
  if (parts.length > 2 || !/^\d+$/.test(parts[0]) || (parts[1] !== undefined && (!/^\d+$/.test(parts[1]) || parts[1].length > scale))) invalid(field);
  const n = Number(parts[0]) * 10 ** scale + Number((parts[1] ?? '').padEnd(scale, '0'));
  if (!Number.isSafeInteger(n) || n < 0 || n > maximum) invalid(field); return n;
}
export type ItemRequest = { business_id: string; job_id: string; operation_key: string; kind: ItemKind;
  service_template_id: string | null; save_template: boolean; name: string; description: string | null; note: string | null;
  quantity_milli: number; unit: string; unit_price_cents: number | null; purchase_cost_cents: number | null;
  supplied_by: 'workshop' | 'customer' | null; material_status: 'pending' | 'acquired' | 'used' | null;
  store_name: string | null; purchased_on: string | null; warranty_months: number | null;
  warranty_coverage: string | null; warranty_exclusions: string | null };
export type ServiceTemplate = { id: string; business_id: string; name: string; description: string | null; unit_price_cents: number | null;
  warranty_months: number | null; warranty_coverage: string | null; warranty_exclusions: string | null };
export type JobItem = Omit<ItemRequest, 'operation_key' | 'save_template'> & { id: string; created_at: string; created_by: string; item_version?: number; service_status?: 'requested' | 'performed' | null };
export function normalizeItem(input: unknown): ItemRequest {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid('request');
  const r = input as Record<string, unknown>;
  const allowed = ['business_id','job_id','operation_key','kind','service_template_id','save_template','name','description','note','quantity_milli','unit','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'];
  if (Object.keys(r).some(k => !allowed.includes(k))) invalid('request');
  for (const k of ['business_id','job_id','operation_key']) if (!itemUuid(r[k])) invalid(k);
  if (!['service','material'].includes(r.kind as string)) invalid('kind');
  const integer = (key: string, maximum: number, required = false) => {
    const n = r[key]; if (n === null || n === undefined) { if (required) invalid(key); return null; }
    if (!Number.isSafeInteger(n) || (n as number) < 0 || (n as number) > maximum) invalid(key); return n as number;
  };
  const quantity = integer('quantity_milli', 1000000, true)!; if (!quantity) invalid('quantity_milli');
  const template = r.service_template_id ?? null;
  if (template !== null && !itemUuid(template)) invalid('service_template_id');
  if (r.save_template !== undefined && typeof r.save_template !== 'boolean') invalid('save_template');
  const purchased = text(r.purchased_on, 'purchased_on', 10);
  if (purchased && (!/^\d{4}-\d{2}-\d{2}$/.test(purchased) || !Number.isFinite(Date.parse(purchased)) || new Date(purchased).toISOString().slice(0, 10) !== purchased)) invalid('purchased_on');
  const result: ItemRequest = { business_id: r.business_id as string, job_id: r.job_id as string, operation_key: r.operation_key as string,
    kind: r.kind as ItemKind, service_template_id: template as string | null, save_template: r.save_template === true,
    name: text(r.name, 'name', 200, true)!, description: text(r.description, 'description', 2000), note: text(r.note, 'note', 2000),
    quantity_milli: quantity, unit: text(r.unit, 'unit', 40, true)!, unit_price_cents: integer('unit_price_cents', 100000000),
    purchase_cost_cents: integer('purchase_cost_cents', 100000000), supplied_by: (r.supplied_by ?? null) as ItemRequest['supplied_by'],
    material_status: (r.material_status ?? null) as ItemRequest['material_status'], store_name: text(r.store_name, 'store_name', 200), purchased_on: purchased,
    warranty_months: integer('warranty_months', 120), warranty_coverage: text(r.warranty_coverage, 'warranty_coverage', 2000), warranty_exclusions: text(r.warranty_exclusions, 'warranty_exclusions', 2000) };
  if (result.kind === 'service') {
    if (quantity !== 1000 || result.unit !== 'servicio' || [result.purchase_cost_cents,result.supplied_by,result.material_status,result.store_name,purchased].some(v => v !== null)) invalid('service');
  } else if (template !== null || result.save_template || !['workshop','customer'].includes(result.supplied_by ?? '') || !['pending','acquired','used'].includes(result.material_status ?? '')) invalid('material');
  if (template && result.save_template) invalid('save_template');
  return result;
}
export function itemRequest(fields: ItemFields, businessId: string, jobId: string, operationKey: string) {
  return normalizeItem({ business_id: businessId, job_id: jobId, operation_key: operationKey, kind: fields.kind,
    service_template_id: fields.templateId || null, save_template: fields.saveTemplate,
    name: fields.name, description: fields.description, note: fields.note, quantity_milli: fields.kind === 'service' ? 1000 : scaledInput(fields.quantity, 3, 1000000, 'quantity', true),
    unit: fields.kind === 'service' ? 'servicio' : fields.unit, unit_price_cents: scaledInput(fields.price, 2, 100000000, 'price'),
    purchase_cost_cents: fields.kind === 'material' ? scaledInput(fields.cost, 2, 100000000, 'cost') : null,
    supplied_by: fields.kind === 'material' ? fields.suppliedBy : null, material_status: fields.kind === 'material' ? fields.materialStatus : null,
    store_name: fields.kind === 'material' ? fields.store : null, purchased_on: fields.kind === 'material' ? fields.purchasedOn : null,
    warranty_months: scaledInput(fields.warrantyMonths, 0, 120, 'warrantyMonths'), warranty_coverage: fields.coverage, warranty_exclusions: fields.exclusions });
}
export const money = (cents: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(cents / 100);
export const decimalText = (value: number | null, scale: number) => value === null ? '' : String(value / 10 ** scale);
export function applyServiceTemplate(fields: ItemFields, template: ServiceTemplate): ItemFields {
  return { ...fields, kind: 'service', templateId: template.id, saveTemplate: false, name: template.name, description: template.description ?? '',
    price: decimalText(template.unit_price_cents, 2), warrantyMonths: decimalText(template.warranty_months, 0), coverage: template.warranty_coverage ?? '', exclusions: template.warranty_exclusions ?? '' };
}
export const lineTotal = (item: Pick<JobItem, 'quantity_milli' | 'unit_price_cents'>) => item.unit_price_cents === null ? null : Math.floor((item.quantity_milli * item.unit_price_cents + 500) / 1000);
export function itemTotals(items: JobItem[]) {
  let services = 0, materials = 0, pending = 0;
  for (const item of items) { const total = lineTotal(item); if (total === null) pending++; else if (item.kind === 'service') services += total; else materials += total; }
  return { services, materials, total: services + materials, pending };
}
export function itemErrorMessage(e: unknown) {
  if (!(e instanceof ItemError)) return 'No se confirmó el guardado. Conserva la captura y reintenta.';
  const labels: Record<string, string> = { name: 'nombre', description: 'descripción', note: 'nota', quantity: 'cantidad', quantity_milli: 'cantidad',
    unit: 'unidad', price: 'precio al cliente', cost: 'costo de compra', purchased_on: 'fecha de compra', warrantyMonths: 'duración de garantía',
    warranty_months: 'duración de garantía', warranty_coverage: 'cobertura', warranty_exclusions: 'exclusiones', store_name: 'tienda' };
  const messages: Record<string, string> = { VALIDATION_ERROR: 'Revisa el campo: ' + (e.field ? labels[e.field] ?? 'datos del concepto' : 'datos del concepto') + '.',
    VERSION_CONFLICT: 'Otro usuario modificó este servicio. Revisa los datos actuales antes de volver a guardar.', INVALID_TRANSITION: 'Un servicio realizado no puede volver a solicitado.',
    AUTH_REQUIRED: 'Inicia sesión para continuar.', SESSION_CHANGED:'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.', ACCESS_DENIED: 'No tienes permiso para esta operación en el taller.',
    REFERENCE_UNAVAILABLE: 'El trabajo o la plantilla ya no están disponibles en este taller.', JOB_CLOSED: 'No puedes agregar conceptos a un trabajo entregado o cancelado.',
    IDEMPOTENCY_CONFLICT: 'La intención guardada tiene otros datos. Conserva la captura y consulta al administrador.', LIMIT_REACHED: 'Se alcanzó el límite de registros de este recorrido.',
    STORAGE_ERROR: 'No se pudo guardar o recuperar la captura local. Reintenta sin borrar los datos.',
    SETUP_REQUIRED: 'Servicios e insumos aún no están habilitados. Conserva tu captura y contacta a soporte.',
    INVALID_DATA: 'La respuesta no coincide con este trabajo. Conserva la intención y consulta al administrador.' };
  return messages[e.code] ?? 'No se confirmó el guardado. Conserva la captura y reintenta.';
}
