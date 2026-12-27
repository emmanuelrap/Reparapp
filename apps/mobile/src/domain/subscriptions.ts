import {itemUuid} from './job-items';

export type SubscriptionPlan='personal'|'business'|'enterprise'|'locations';
export type SubscriptionMonths=1|3|12;
export const subscriptionPlans=[
 {code:'personal',label:'Personal',summary:'1 local · Solo el propietario',selfService:true},
 {code:'business',label:'Negocio',summary:'Hasta 3 locales · Hasta 5 trabajadores por local, además del propietario',selfService:true},
 {code:'enterprise',label:'Enterprise',summary:'Locales, equipo y necesidades especiales según cotización',selfService:false},
 {code:'locations',label:'Por talleres',summary:'Pagado con Mercado Pago según el número de talleres',selfService:false},
] as const;
export const subscriptionTerms=[{months:1,label:'1 mes'},{months:3,label:'3 meses'},{months:12,label:'1 año'}] as const;
export type SubscriptionScope={actorId:string;businessId:string};
export type CheckoutRequest={business_id:string;action:'checkout';operation_key:string;plan_code:'personal'|'business';months:SubscriptionMonths;expected_version:number;price_version:number;quoted_amount_cents:number;acknowledge_simulation:true};
export type SubscriptionCatalog={price_version:number;currency:'MXN';provisional:true;plans:{code:'personal'|'business';periods:{months:SubscriptionMonths;amount_cents:number}[]}[]};
export type SubscriptionEntry={account_id:string;plan_code:SubscriptionPlan;terms_version:number;version:number;period_start:string;period_end:string;source:'simulation'|'provider'|'contract';max_locations:number;max_workers_per_location:number};
export type SubscriptionSnapshot={business_id:string;account_id:string|null;simulation_enabled:boolean;server_now:string;subscription:SubscriptionEntry|null;catalog:SubscriptionCatalog};
export type CheckoutReceipt={business_id:string;account_id:string;operation_key:string;plan_code:'personal'|'business';months:SubscriptionMonths;version:number;period_start:string;period_end:string;payment_status:'simulated';charged:false;amount_cents:number;currency:'MXN';price_version:number};
export class SubscriptionError extends Error {constructor(public code:string){super(code);}}
const invalid=():never=>{throw new SubscriptionError('INVALID_DATA');};
export const subscriptionRecord=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
const id=(v:unknown):string=>itemUuid(v)?v as string:invalid();
const integer=(v:unknown,min=0):number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=2147483646?v:invalid();
const stamp=(v:unknown):string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?v:invalid();
const periods=(r:Record<string,unknown>)=>{const start=stamp(r.period_start),end=stamp(r.period_end);if(Date.parse(start)>=Date.parse(end))invalid();return {period_start:start,period_end:end};};
export function normalizeCheckout(input:unknown):CheckoutRequest {
 const r=subscriptionRecord(input);
 if(Object.keys(r).some(k=>!['business_id','action','operation_key','plan_code','months','expected_version','price_version','quoted_amount_cents','acknowledge_simulation'].includes(k))||r.action!=='checkout'||!['personal','business'].includes(r.plan_code as string)||![1,3,12].includes(r.months as number)||r.acknowledge_simulation!==true)throw new SubscriptionError('VALIDATION_ERROR');
 return {business_id:id(r.business_id),action:'checkout',operation_key:id(r.operation_key),plan_code:r.plan_code as CheckoutRequest['plan_code'],months:r.months as SubscriptionMonths,expected_version:integer(r.expected_version),price_version:integer(r.price_version,1),quoted_amount_cents:integer(r.quoted_amount_cents,1),acknowledge_simulation:true};
}
export function decodeSubscriptionCatalog(value:unknown):SubscriptionCatalog{
 const r=subscriptionRecord(value);if(r.currency!=='MXN'||r.provisional!==true||!Array.isArray(r.plans)||r.plans.length!==2)invalid();
 const plans=(r.plans as unknown[]).map(v=>{const p=subscriptionRecord(v);if(!['personal','business'].includes(p.code as string)||!Array.isArray(p.periods)||p.periods.length!==3)invalid();
  const periods=(p.periods as unknown[]).map(v=>{const t=subscriptionRecord(v);if(![1,3,12].includes(t.months as number))invalid();return {months:t.months as SubscriptionMonths,amount_cents:integer(t.amount_cents,1)};});if(new Set(periods.map(p=>p.months)).size!==3)invalid();return {code:p.code as 'personal'|'business',periods};
 });if(new Set(plans.map(p=>p.code)).size!==2)invalid();
 return {price_version:integer(r.price_version,1),currency:'MXN',provisional:true,plans};
}
export function decodeSubscription(value:unknown,businessId:string):SubscriptionSnapshot {
 const r=subscriptionRecord(value);if(r.business_id!==businessId||typeof r.simulation_enabled!=='boolean')invalid();
 const account=r.account_id===null?null:id(r.account_id);let subscription:SubscriptionEntry|null=null;
 if(r.subscription!==null){const s=subscriptionRecord(r.subscription);if(s.account_id!==account||!['personal','business','enterprise','locations'].includes(s.plan_code as string)||!['simulation','provider','contract'].includes(s.source as string))invalid();
  subscription={account_id:id(s.account_id),plan_code:s.plan_code as SubscriptionPlan,terms_version:integer(s.terms_version,1),version:integer(s.version,1),...periods(s),source:s.source as SubscriptionEntry['source'],max_locations:integer(s.max_locations,1),max_workers_per_location:integer(s.max_workers_per_location)};
 }
 return {business_id:id(r.business_id),account_id:account,simulation_enabled:r.simulation_enabled as boolean,server_now:stamp(r.server_now),subscription,catalog:decodeSubscriptionCatalog(r.catalog)};
}
export function decodeCheckout(value:unknown,request:CheckoutRequest):CheckoutReceipt {
 const envelope=subscriptionRecord(value),r=subscriptionRecord(envelope.receipt);
 if(envelope.ok!==true||typeof envelope.replayed!=='boolean'||r.business_id!==request.business_id||r.operation_key!==request.operation_key||r.plan_code!==request.plan_code||r.months!==request.months||r.version!==request.expected_version+1||r.payment_status!=='simulated'||r.charged!==false||r.currency!=='MXN'||r.price_version!==request.price_version||r.amount_cents!==request.quoted_amount_cents)invalid();
 return {business_id:id(r.business_id),account_id:id(r.account_id),operation_key:id(r.operation_key),plan_code:request.plan_code,months:request.months,version:integer(r.version,1),...periods(r),payment_status:'simulated',charged:false,amount_cents:integer(r.amount_cents,1),currency:'MXN',price_version:request.price_version};
}
export function subscriptionErrorMessage(e:unknown){
 if(!(e instanceof SubscriptionError))return 'No se pudo confirmar la operación. Conservamos el intento para volver a comprobarlo.';
 return ({ACCESS_DENIED:'Solo el propietario autorizado puede administrar esta suscripción.',SESSION_CHANGED:'La sesión cambió durante la operación. Conserva el intento y vuelve a entrar con la misma cuenta para comprobarlo.',SETUP_REQUIRED:'La suscripción todavía no está disponible. Consulta al administrador.',PAYMENT_NOT_CONFIGURED:'La activación está deshabilitada mientras se prepara el cobro.',ACTIVE_PLAN_CHANGE:'Puedes renovar tu plan actual. El cambio de plan durante una vigencia activa todavía no está disponible.',PLAN_CAPACITY_EXCEEDED:'Tu equipo o locales superan la capacidad de este plan. Elige un plan que los incluya.',VERSION_CONFLICT:'La suscripción cambió en otro intento. Consulta su estado antes de iniciar otra operación.',STORAGE_ERROR:'No pudimos recuperar o guardar el intento en este dispositivo. No se inició un intento nuevo.',INVALID_DATA:'La respuesta no coincide con tu solicitud. Conservamos el intento para comprobarlo.',VALIDATION_ERROR:'Revisa el plan y el periodo seleccionado.',IDEMPOTENCY_CONFLICT:'Este intento no coincide con el registrado. No se realizará otro automáticamente.',CONTRACT_REQUIRED:'Esta suscripción requiere atención comercial; no puede modificarse con un pago simulado.'} as Record<string,string>)[e.code]??'No se pudo confirmar la operación. Conservamos el intento para volver a comprobarlo.';
}

export function subscriptionReadErrorMessage(e:unknown){
 if(e instanceof SubscriptionError&&['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR'].includes(e.code))return subscriptionErrorMessage(e);
 return 'No se pudo consultar la suscripción. Vuelve a consultar para obtener información vigente.';
}
