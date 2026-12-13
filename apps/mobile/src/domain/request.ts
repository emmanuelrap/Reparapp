import { normalizeRequestedServices } from './reception-services';
import {isAssetKind} from './repair-sectors';
import { DomainError, type ReceiveRequest } from './types';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function invalid(field: string): never { throw new DomainError('VALIDATION_ERROR', field); }
function object(input: unknown, allowed: string[], field: string): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid(field);
  const value = input as Record<string, unknown>;
  if (Object.keys(value).some(key => !allowed.includes(key))) invalid(field);
  return value;
}
function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) invalid(field);
  return value.toLowerCase();
}
function text(value: unknown, field: string, max: number, required = false): string | null {
  if ((value === undefined || value === null) && !required) return null;
  if (typeof value !== 'string') invalid(field);
  const result = value.trim();
  if (Array.from(result).length > max || (required && !result)) invalid(field);
  return result || null;
}
export function normalizeRequest(input: unknown): ReceiveRequest {
  const r = object(input, ['business_id', 'operation_key', 'customer', 'vehicle',
    'intake_reason', 'internal_note', 'estimated_duration_minutes', 'planned_delivery_date', 'requested_services'], 'request');
  const customerRecord = object(r.customer, ['mode', 'id', 'name', 'phone', 'address', 'internal_note'], 'customer');
  let customer: ReceiveRequest['customer'];
  if (customerRecord.mode === 'existing') {
    object(r.customer, ['mode', 'id'], 'customer');
    customer = { mode: 'existing', id: uuid(customerRecord.id, 'customer.id') };
  } else if (customerRecord.mode === 'new') {
    object(r.customer, ['mode', 'name', 'phone', 'address', 'internal_note'], 'customer');
    customer = { mode: 'new', name: text(customerRecord.name, 'customer.name', 200, true)!,
      phone: text(customerRecord.phone, 'customer.phone', 40),
      address: text(customerRecord.address, 'customer.address', 500),
      internal_note: text(customerRecord.internal_note, 'customer.internal_note', 4000) };
  } else invalid('customer.mode');
  const vehicleRecord = object(r.vehicle, ['mode', 'id', 'description', 'brand', 'model', 'plate', 'internal_note','asset_kind','serial_number'], 'vehicle');
  let vehicle: ReceiveRequest['vehicle'];
  if (vehicleRecord.mode === 'existing') {
    object(r.vehicle, ['mode', 'id'], 'vehicle');
    vehicle = { mode: 'existing', id: uuid(vehicleRecord.id, 'vehicle.id') };
  } else if (vehicleRecord.mode === 'new') {
    object(r.vehicle, ['mode', 'description', 'brand', 'model', 'plate', 'internal_note','asset_kind','serial_number'], 'vehicle');
    if(vehicleRecord.asset_kind!==undefined&&!isAssetKind(vehicleRecord.asset_kind))invalid('vehicle.asset_kind');
    if(vehicleRecord.asset_kind&&vehicleRecord.asset_kind!=='vehicle'&&text(vehicleRecord.plate,'vehicle.plate',30))invalid('vehicle.plate');
    vehicle = { mode: 'new', description: text(vehicleRecord.description, 'vehicle.description', 200, true)!,
      brand: text(vehicleRecord.brand, 'vehicle.brand', 100),
      model: text(vehicleRecord.model, 'vehicle.model', 100),
      plate: text(vehicleRecord.plate, 'vehicle.plate', 30),
      internal_note: text(vehicleRecord.internal_note, 'vehicle.internal_note', 4000),
      ...(vehicleRecord.asset_kind!==undefined?{asset_kind:vehicleRecord.asset_kind as import('./repair-sectors').AssetKind}:{}),
      ...(vehicleRecord.serial_number!==undefined?{serial_number:text(vehicleRecord.serial_number,'vehicle.serial_number',100)}:{}) };
  } else invalid('vehicle.mode');
  const duration = r.estimated_duration_minutes ?? null;
  if (duration !== null && (typeof duration !== 'number' || !Number.isInteger(duration) ||
    duration <= 0 || duration > 2147483647)) invalid('estimated_duration_minutes');
  const date = text(r.planned_delivery_date, 'planned_delivery_date', 10);
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date)) invalid('planned_delivery_date');
  const services = r.requested_services === undefined ? [] : normalizeRequestedServices(r.requested_services);
  return {
    business_id: uuid(r.business_id, 'business_id'), operation_key: uuid(r.operation_key, 'operation_key'),
    customer, vehicle, intake_reason: text(r.intake_reason, 'intake_reason', 2000, true)!,
    internal_note: text(r.internal_note, 'internal_note', 4000),
    estimated_duration_minutes: duration as number | null, planned_delivery_date: date,
    ...(services.length ? { requested_services: services } : {}),
  };
}

export const canonicalRequest = (request: ReceiveRequest) =>
  JSON.stringify({ contract_version: 1, request });
