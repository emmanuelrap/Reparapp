import { DomainError } from './types';
import { ItemError, itemUuid, scaledInput, type ServiceTemplate } from './job-items';
export type RequestedService = { service_template_id: string | null; name: string; description: string | null;
  unit_price_cents: number | null; warranty_months: number | null; warranty_coverage: string | null; warranty_exclusions: string | null };
export type RequestedServiceFields = { key: string; templateId: string; name: string; description: string; price: string;
  warrantyMonths: number | null; coverage: string | null; exclusions: string | null };
export const newRequestedService = (key: string): RequestedServiceFields => ({ key, templateId: '', name: '', description: '', price: '', warrantyMonths: null, coverage: null, exclusions: null });
export const requestedServiceFromTemplate = (key: string, t: ServiceTemplate): RequestedServiceFields => ({ key, templateId: t.id,
  name: t.name, description: t.description ?? '', price: t.unit_price_cents === null ? '' : String(t.unit_price_cents / 100),
  warrantyMonths: t.warranty_months, coverage: t.warranty_coverage, exclusions: t.warranty_exclusions });
export function normalizeRequestedServices(value: unknown): RequestedService[] {
  if (!Array.isArray(value) || value.length > 20) throw new DomainError('VALIDATION_ERROR', 'requested_services');
  return value.map((input, index) => {
    const field = `requested_services.${index}`;
    const fail = (suffix = ''): never => { throw new DomainError('VALIDATION_ERROR', field + suffix); };
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail();
    const r = input as Record<string, unknown>;
    if (Object.keys(r).some(k => !['service_template_id','name','description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions'].includes(k))) fail();
    const text = (key: string, max: number, required = false) => {
      const value = r[key]; if (value === undefined || value === null) { if (required) fail('.' + key); return null; }
      if (typeof value !== 'string') fail('.' + key);
      const s = (value as string).trim(); if (Array.from(s).length > max || (required && !s)) fail('.' + key); return s || null;
    };
    const integer = (key: string, max: number) => {
      const n = r[key]; if (n === undefined || n === null) return null;
      if (!Number.isSafeInteger(n) || (n as number) < 0 || (n as number) > max) fail('.' + key); return n as number;
    };
    const template = r.service_template_id ?? null;
    if (template !== null && !itemUuid(template)) fail('.service_template_id');
    return { service_template_id: template === null ? null : (template as string).toLowerCase(), name: text('name', 200, true)!, description: text('description', 2000),
      unit_price_cents: integer('unit_price_cents', 100000000), warranty_months: integer('warranty_months', 120),
      warranty_coverage: text('warranty_coverage', 2000), warranty_exclusions: text('warranty_exclusions', 2000) };
  });
}
export function requestedServicesFromFields(fields: RequestedServiceFields[]): RequestedService[] {
  return fields.map((f, index) => {
    try {
      return normalizeRequestedServices([{ service_template_id: f.templateId || null, name: f.name, description: f.description,
        unit_price_cents: scaledInput(f.price, 2, 100000000, 'price'), warranty_months: f.warrantyMonths,
        warranty_coverage: f.coverage, warranty_exclusions: f.exclusions }])[0];
    } catch (e) {
      const suffix = e instanceof ItemError ? '.unit_price_cents' : e instanceof DomainError ? (e.field ?? '').replace('requested_services.0', '') : '';
      throw new DomainError('VALIDATION_ERROR', `requested_services.${index}` + suffix);
    }
  });
}
export function validServiceDraft(value: unknown): value is RequestedServiceFields[] {
  if (!Array.isArray(value) || value.length > 20) return false;
  const keys = new Set<string>();
  return value.every(f => {
    if (!f || typeof f !== 'object' || !['key','templateId','name','description','price'].every(k => typeof f[k] === 'string') || !itemUuid(f.key) || keys.has(f.key) || (f.templateId && !itemUuid(f.templateId))) return false;
    keys.add(f.key);
    return (f.warrantyMonths === null || (Number.isInteger(f.warrantyMonths) && f.warrantyMonths >= 0 && f.warrantyMonths <= 120)) &&
      (f.coverage === null || typeof f.coverage === 'string') && (f.exclusions === null || typeof f.exclusions === 'string');
  });
}
