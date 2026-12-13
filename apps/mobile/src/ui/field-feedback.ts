import { ItemError, type ItemFields } from '../domain/job-items';
import { FollowupError } from '../domain/job-followup';

type ItemField = Exclude<keyof ItemFields, 'kind' | 'templateId' | 'saveTemplate'>;
const aliases: Record<string, ItemField> = {
  name:'name', description:'description', note:'note', quantity:'quantity', quantity_milli:'quantity', unit:'unit',
  price:'price', unit_price_cents:'price', cost:'cost', purchase_cost_cents:'cost', store:'store', store_name:'store',
  purchasedOn:'purchasedOn', purchased_on:'purchasedOn', warrantyMonths:'warrantyMonths', warranty_months:'warrantyMonths',
  coverage:'coverage', warranty_coverage:'coverage', exclusions:'exclusions', warranty_exclusions:'exclusions',
  suppliedBy:'suppliedBy', supplied_by:'suppliedBy', materialStatus:'materialStatus', material_status:'materialStatus',
};
// Messages mirror job-items' existing limits; they do not perform validation.
export const itemFieldMessages: Record<ItemField, string> = {
  name:'Escribe un nombre de hasta 200 caracteres.', description:'Usa hasta 2,000 caracteres.', note:'Usa hasta 2,000 caracteres.',
  quantity:'Escribe una cantidad mayor que 0 y hasta 1,000, con máximo tres decimales.', unit:'Escribe una unidad de hasta 40 caracteres.',
  price:'Usa un importe entre 0 y 1,000,000 MXN, con máximo dos decimales, o déjalo vacío.',
  cost:'Usa un costo entre 0 y 1,000,000 MXN, con máximo dos decimales, o déjalo vacío.',
  suppliedBy:'Elige Taller o Cliente.', materialStatus:'Elige Pendiente, Conseguido o Utilizado.', store:'Usa hasta 200 caracteres.',
  purchasedOn:'Escribe una fecha válida AAAA-MM-DD o déjala vacía.', warrantyMonths:'Usa meses enteros entre 0 y 120, o déjalo vacío.',
  coverage:'Usa hasta 2,000 caracteres.', exclusions:'Usa hasta 2,000 caracteres.',
};
export const serviceFeedbackFields = ['name','price','note','warrantyMonths','coverage','exclusions'] as const;
export function itemFieldFeedback(error: unknown, visibleFields?: readonly string[]) {
  const field = error instanceof ItemError && error.code === 'VALIDATION_ERROR' && error.field ? aliases[error.field] : undefined;
  return field && (!visibleFields || visibleFields.includes(field)) ? { field, message: itemFieldMessages[field] } : null;
}
const paymentMessages: Record<string, string> = {
  amount:'Escribe un importe mayor que 0 y hasta 1,000,000 MXN, con máximo dos decimales.',
  date:'Escribe una fecha válida AAAA-MM-DD, no posterior al día del negocio.',
  method:'Selecciona un método disponible o Sin indicar.', note:'Usa hasta 2,000 caracteres.',
  reason:'Escribe un motivo de entre 1 y 2,000 caracteres.',
};
export function paymentFieldFeedback(error: unknown) {
  const field = error instanceof ItemError && error.code === 'VALIDATION_ERROR' ? error.field : undefined;
  return field && paymentMessages[field] ? { field, message: paymentMessages[field] } : null;
}
export function followupFieldFeedback(error: unknown) {
  if (!(error instanceof FollowupError || error instanceof ItemError) || error.code !== 'VALIDATION_ERROR') return null;
  if (error.field === 'planned_delivery_date') return { field:'date', message:'Usa una fecha válida AAAA-MM-DD, no anterior a la recepción, o déjala vacía.' };
  if (error.field === 'delivered_on') return { field:'date', message:'Usa una fecha válida AAAA-MM-DD, entre la recepción y el día del negocio.' };
  if (error.field === 'reason') return { field:'reason', message:'Escribe un motivo de entre 1 y 2,000 caracteres.' };
  return null;
}
