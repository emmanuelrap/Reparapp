import type { FormFields } from './draft';
import type { Vehicle } from './types';

export function changeReceptionField<K extends keyof FormFields>(fields: FormFields, key: K, value: FormFields[K]): FormFields {
  if (fields[key] === value) return fields;
  const next = { ...fields, [key]: value };
  if (key === 'customerId' || key === 'customerMode') {
    return { ...next, vehicleId: '', vehicleMode: next.customerMode === 'existing' && next.customerId ? 'existing' : 'new',
      description: '', brand: '', model: '', plate: '',...(next.serialNumber!==undefined?{serialNumber:''}:{}) };
  }
  return next;
}

// Options arrive in server order: last used DESC NULLS LAST, creation/id ASC.
// Invoke only for a deliberate client change or an explicit switch to saved vehicles.
export function defaultCustomerVehicle(fields: FormFields, options: Vehicle[], customerId: string, locked: boolean): FormFields {
  if (locked || fields.customerMode !== 'existing' || fields.customerId !== customerId ||
    fields.vehicleMode !== 'existing' || fields.vehicleId) return fields;
  if (options.some(v => v.customer_id !== customerId || v.archived_at !== null)) return fields;
  return options.length ? { ...fields, vehicleId: options[0]!.id } : { ...fields, vehicleMode: 'new' };
}
