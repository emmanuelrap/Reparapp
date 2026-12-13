import { decodePaymentSummary } from '../domain/job-payments';
import {decodeJobFinancialBatch,validateFinancialRefs,type FinancialJobRef} from '../domain/job-financial-batch';
import {isAssetKind,isRepairSector,type RepairSector} from '../domain/repair-sectors';
import {normalizeDetails} from '../domain/job-details';
import {ItemError} from '../domain/job-items';
import { homeStatuses, validHomeCursor, cursorForJob, compareHomeCursors, type HomeSummary, type HomeCursor } from '../domain/workshop-home';
import { isCalendarDate } from '../domain/job-followup';
import { decodeFollowupState } from './job-followup';
import { normalizeItem, type JobItem, type ServiceTemplate } from '../domain/job-items';
import type { Customer, Vehicle, Job, JobDetail, JobEvent, JobPage, JobStatus } from '../domain/types';

export type WorkshopAccess = { id: string; name: string; timezone: string; role: 'owner' | 'operator'; sector?:RepairSector };
export type AccountAccess = { profile: { id: string; name: string; username: string | null }; workshops: WorkshopAccess[] };
export type ReadQuery = {
  select: string; equals?: Record<string, string | boolean>; limit?: number;
  isNull?: string[]; search?: { columns: string[]; term: string };
  order?: { column: string; ascending: boolean; nullsFirst?: boolean }[]; after?: JobPage['next_cursor'];
};
export interface WorkshopReadPort {
  rpc?(name: string, request: Record<string, unknown>, signal?: AbortSignal): Promise<{ data: unknown; error: { code?: string; message?: string; details?:string } | null }>;
  read(table: string, query: ReadQuery, signal?: AbortSignal): Promise<{
    data: unknown; error: { code?: string; status?: number } | null;
  }>;
}
export class WorkshopReadError extends Error {
  constructor(public code: 'SETUP_REQUIRED' | 'NO_PROFILE' | 'NO_ACCESS' | 'NOT_FOUND' | 'UNAVAILABLE' | 'INVALID_DATA') { super(code); }
}
export function workshopErrorMessage(error: unknown) {
  if (!(error instanceof WorkshopReadError)) return 'No se pudo consultar la información del negocio. Revisa tu conexión y vuelve a intentarlo.';
  return {
    SETUP_REQUIRED: 'Los datos del negocio aún no están disponibles. Contacta a soporte.',
    NO_PROFILE: 'Tu cuenta no tiene un perfil registrado. Consulta al administrador.',
    NO_ACCESS: 'No tienes acceso activo a este negocio. Consulta al propietario o actualiza tus accesos.',
    NOT_FOUND: 'El trabajo no está disponible en este negocio.',
    UNAVAILABLE: 'No se pudo consultar la información del negocio. Revisa tu conexión y vuelve a intentarlo.',
    INVALID_DATA: 'La información recibida está incompleta o no coincide con el negocio. No se mostrará; consulta al administrador.',
  }[error.code];
}
const statuses: JobStatus[] = ['new', 'in_progress', 'blocked', 'completed', 'delivered', 'cancelled'];
const invalid = (): never => { throw new WorkshopReadError('INVALID_DATA'); };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid();
const string = (value: unknown): string => typeof value === 'string' && value.length > 0 ? value : invalid();
const nullable = (value: unknown): string | null => value === null ? null : string(value);
const uuid = (value: unknown): string => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(string(value)) ? value as string : invalid();
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : invalid();
const one = (value: unknown) => record(Array.isArray(value) ? value.length === 1 ? value[0] : invalid() : value);
const timestamp = (value: unknown): string => /^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(string(value)) && Number.isFinite(Date.parse(value as string)) ? value as string : invalid();
// PostgreSQL cursors retain microseconds; Date.parse alone collapses distinct rows.
const preciseTimestamp=(value:string):bigint=>{timestamp(value);const fraction=value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1]??'';return BigInt(Date.parse(value))*1000n+BigInt(fraction.padEnd(6,'0').slice(3,6));};
function audit(row: Record<string, unknown>) {
  if (!Number.isInteger(row.version) || (row.version as number) < 1) invalid();
  return { created_at: timestamp(row.created_at), updated_at: timestamp(row.updated_at),
    created_by: uuid(row.created_by), updated_by: uuid(row.updated_by), version: row.version as number };
}
function tenant(row: Record<string, unknown>, businessId: string) {
  if (row.business_id !== businessId) invalid();
  return { id: uuid(row.id), business_id: businessId };
}
export const JOB_SELECT = 'id,business_id,customer_id,intake_reason,diagnosis,internal_note,status,estimated_duration_minutes,planned_delivery_date,created_at,updated_at,created_by,updated_by,version,customer:customers(id,business_id,name,phone,address,internal_note,archived_at,created_at,updated_at,created_by,updated_by,version),vehicle_detail:job_vehicle_details(business_id,job_id,vehicle:vehicles(*))';
function decodeJob(value: unknown, businessId: string): JobDetail {
  const row = record(value), c = one(row.customer), link = one(row.vehicle_detail), v = one(link.vehicle);
  const id = uuid(row.id);
  if (!statuses.includes(row.status as JobStatus) || link.business_id !== businessId || link.job_id !== id || row.customer_id !== c.id) invalid();
  if (row.estimated_duration_minutes !== null && (!Number.isInteger(row.estimated_duration_minutes) || (row.estimated_duration_minutes as number) <= 0)) invalid();
  const date = nullable(row.planned_delivery_date);
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) invalid();
  const job: Job = { ...tenant(row, businessId), ...audit(row), customer_id: uuid(row.customer_id),
    intake_reason: string(row.intake_reason), diagnosis: nullable(row.diagnosis), internal_note: nullable(row.internal_note),
    status: row.status as JobStatus, estimated_duration_minutes: row.estimated_duration_minutes as number | null, planned_delivery_date: date };
  const customer = decodeCustomer(c, businessId), vehicle = decodeVehicle(v, businessId);
  return { job, customer, vehicle, events: [] };
}

export const CUSTOMER_SELECT = 'id,business_id,name,phone,address,internal_note,archived_at,created_at,updated_at,created_by,updated_by,version';
export const VEHICLE_SELECT = '*';
export function decodeCustomer(c: Record<string, unknown>, businessId: string): Customer {
  return { ...tenant(c, businessId), ...audit(c), name: string(c.name), phone: nullable(c.phone),
    address: nullable(c.address), internal_note: nullable(c.internal_note), archived_at: nullable(c.archived_at) };
}
export function decodeVehicle(v: Record<string, unknown>, businessId: string): Vehicle {
  if(v.asset_kind!==undefined&&!isAssetKind(v.asset_kind))invalid();
  if(v.serial_number!==undefined&&v.serial_number!==null&&(typeof v.serial_number!=='string'||Array.from(v.serial_number).length>100))invalid();
  return { ...tenant(v, businessId), ...audit(v), description: string(v.description), brand: nullable(v.brand),
    ...(v.asset_kind!==undefined?{asset_kind:v.asset_kind as Vehicle['asset_kind'],serial_number:v.serial_number===undefined?null:v.serial_number as string|null}:{}),
    customer_id: v.customer_id === null ? null : uuid(v.customer_id), model: nullable(v.model), plate: nullable(v.plate), internal_note: nullable(v.internal_note), archived_at: nullable(v.archived_at) };
}
// Protected workshop adapter. RLS is the authority; mutations use bounded RPCs only.
export class WorkshopReader {
  constructor(private port: WorkshopReadPort) {}
  async paymentSummaries(actorId:string,businessId:string,jobs:readonly FinancialJobRef[],signal?:AbortSignal){
    const refs=jobs.map(j=>({...j}));validateFinancialRefs(refs);
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(!refs.length)return [];
    await this.authorize(actorId,businessId,signal);
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(!this.port.rpc)throw new WorkshopReadError('SETUP_REQUIRED');
    let response;try{response=await this.port.rpc('read_job_payment_summaries',{business_id:businessId,job_ids:refs.map(j=>j.id)},signal);}catch{throw new WorkshopReadError('UNAVAILABLE');}
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(response.error)throw new WorkshopReadError(['AUTH_REQUIRED','ACCESS_DENIED'].includes(response.error.message??'')||response.error.code?.startsWith('PGRST3')?'NO_ACCESS':['42501','42883'].includes(response.error.code??'')||response.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'UNAVAILABLE');
    let result;try{result=decodeJobFinancialBatch(response.data,businessId,refs);}catch{throw new WorkshopReadError('INVALID_DATA');}
    await this.authorize(actorId,businessId,signal);
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');return result;
  }
  async updateDetails(actorId:string,input:unknown){
    const request=normalizeDetails(input);await this.authorize(actorId,request.business_id);
    if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
    let response;try{response=await this.port.rpc('update_job_details',request);}catch{throw new ItemError('REMOTE_ERROR');}
    // A different session must not turn a remote rejection into a definitive local release.
    await this.authorize(actorId,request.business_id);
    const {data,error}=response;
    if(error){const known=['AUTH_REQUIRED','ACCESS_DENIED','VERSION_CONFLICT','REFERENCE_UNAVAILABLE','JOB_CLOSED','REASON_REQUIRED','VALIDATION_ERROR','IDEMPOTENCY_CONFLICT','LIMIT_REACHED'];throw new ItemError(error.code?.startsWith('PGRST3')?'AUTH_REQUIRED':error.code==='P0001'&&known.includes(error.message??'')?error.message!:['42501','42883'].includes(error.code??'')||error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR');}
    const r=data as {ok:boolean;replayed:boolean;data:{job_id:string;job_version:number;changed:boolean;changes:Record<string,unknown>}}|null,v=r?.data;
    if(r?.ok!==true||typeof r.replayed!=='boolean'||!v||v.job_id!==request.job_id||typeof v.changed!=='boolean'||v.job_version!==request.expected_version+(v.changed?1:0)||!v.changes||Object.keys(v.changes).length!==Object.keys(request.changes).length||Object.entries(request.changes).some(([k,x])=>v.changes[k]!==x))throw new ItemError('INVALID_DATA');
    return v;
  }
  async searchJobs(actorId:string,businessId:string,term:string,cursor:JobPage['next_cursor'],signal:AbortSignal,status?:JobStatus):Promise<JobPage>{
    await this.authorize(actorId,businessId,signal);term=term.trim();
    if(signal.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(Array.from(term).length>200||status&&!statuses.includes(status))invalid();if(cursor){timestamp(cursor.created_at);uuid(cursor.id);}
    if(!this.port.rpc)throw new WorkshopReadError('SETUP_REQUIRED');
    let response;try{response=await this.port.rpc('search_workshop_jobs',{business_id:businessId,term,status:status??null,cursor},signal);}catch{throw new WorkshopReadError('UNAVAILABLE');}
    if(signal.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(response.error)throw new WorkshopReadError(response.error.code?.startsWith('PGRST3')||['AUTH_REQUIRED','ACCESS_DENIED'].includes(response.error.message??'')?'NO_ACCESS':['42501','42883'].includes(response.error.code??'')||response.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'UNAVAILABLE');
    const rows=array(response.data);if(rows.length>21)invalid();
    const decoded=rows.map(r=>decodeJob(r,businessId));let previous=cursor;
    for(const d of decoded){if(status&&d.job.status!==status)invalid();const next={created_at:d.job.created_at,id:d.job.id};if(previous&&(preciseTimestamp(next.created_at)>preciseTimestamp(previous.created_at)||preciseTimestamp(next.created_at)===preciseTimestamp(previous.created_at)&&next.id>=previous.id))invalid();previous=next;}
    if(new Set(decoded.map(d=>d.job.id)).size!==decoded.length)invalid();
    const items=decoded.slice(0,20),last=items.at(-1);return {items,next_cursor:rows.length>20&&last?{created_at:last.job.created_at,id:last.job.id}:null};
  }
  private async rows(table: string, query: ReadQuery, signal?: AbortSignal): Promise<unknown[]> {
    try {
      if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
      const { data, error } = await this.port.read(table, query, signal);
      if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
      if (error) throw new WorkshopReadError(error.status === 401 || error.code?.startsWith('PGRST3') ? 'NO_ACCESS' :
        error.code === '42501' || error.code?.startsWith('PGRST2') ? 'SETUP_REQUIRED' : 'UNAVAILABLE');
      return array(data);
    } catch (error) { throw error instanceof WorkshopReadError ? error : new WorkshopReadError('UNAVAILABLE'); }
  }
  async access(actorId: string, signal?: AbortSignal): Promise<AccountAccess> {
    uuid(actorId);
    const profiles = await this.rows('profiles', { select: 'id,name,username', equals: { id: actorId }, limit: 2 }, signal);
    if (!profiles.length) throw new WorkshopReadError('NO_PROFILE');
    if (profiles.length !== 1) invalid();
    const p = record(profiles[0]);
    if (p.id !== actorId) invalid();
    const members = await this.rows('business_members', {
      select: 'business_id,user_id,role,is_active,business:businesses(*)',
      equals: { user_id: actorId, is_active: true }, order: [{ column: 'business_id', ascending: true }], limit: 101,
    }, signal);
    if (members.length > 100) invalid(); // Do not silently select from a truncated access list.
    const workshops = members.map(value => {
      const m = record(value), b = one(m.business);
      if (m.user_id !== actorId || m.is_active !== true || m.business_id !== b.id || !['owner', 'operator'].includes(m.role as string)) invalid();
      const timezone = string(b.timezone);
      try { new Intl.DateTimeFormat('es-MX', { timeZone: timezone }); } catch { invalid(); }
      if(b.repair_sector!==undefined&&!isRepairSector(b.repair_sector))invalid();
      return { id: uuid(b.id), name: string(b.name), timezone, role: m.role as 'owner' | 'operator',...(b.repair_sector!==undefined?{sector:b.repair_sector as RepairSector}:{}) };
    });
    if (new Set(workshops.map(b => b.id)).size !== workshops.length) invalid();
    return { profile: { id: uuid(p.id), name: string(p.name), username: nullable(p.username) }, workshops };
  }
  private async authorize(actorId: string, businessId: string, signal?: AbortSignal) {
    uuid(businessId);
    const access = await this.access(actorId, signal);
    if (!access.workshops.some(b => b.id === businessId)) throw new WorkshopReadError('NO_ACCESS');
  }
  async jobItems(actorId: string, businessId: string, jobId: string, signal?: AbortSignal): Promise<JobItem[]> {
    uuid(jobId); await this.authorize(actorId, businessId, signal);
    const rows = await this.rows('job_items', { select: '*', equals: { business_id: businessId, job_id: jobId },
      order: [{ column: 'created_at', ascending: true }, { column: 'id', ascending: true }], limit: 501 }, signal);
    if (rows.length > 500) invalid();
    return rows.map(value => {
      const row = record(value); tenant(row, businessId); if (row.job_id !== jobId) invalid();
      for (const key of ['description','note','service_template_id','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions']) if (!(key in row)) invalid();
      try {
        const { id, created_at, created_by, service_status, item_version, ...fields } = row;
        const version = item_version === undefined ? 1 : item_version;
        if (!Number.isInteger(version) || (version as number) < 1) invalid();
        const status = service_status === undefined ? (row.kind === 'service' ? 'performed' : null) : service_status;
        if (row.kind === 'service' ? !['requested','performed'].includes(status as string) : status !== null) invalid();
        const { operation_key, save_template, ...item } = normalizeItem({ ...fields, operation_key: uuid(id), save_template: false });
        return { ...item, item_version: version as number, service_status: status as JobItem['service_status'], id: uuid(id), created_at: timestamp(created_at), created_by: uuid(created_by) };
      } catch { return invalid(); }
    });
  }
  async serviceTemplates(actorId: string, businessId: string, signal?: AbortSignal): Promise<ServiceTemplate[]> {
    await this.authorize(actorId, businessId, signal);
    const rows = await this.rows('service_templates', { select: 'id,business_id,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions',
      equals: { business_id: businessId }, order: [{ column: 'name', ascending: true }, { column: 'id', ascending: true }], limit: 501 }, signal);
    if (rows.length > 500) invalid();
    return rows.map(value => {
      const t = record(value); tenant(t, businessId);
      for (const key of ['description','unit_price_cents','warranty_months','warranty_coverage','warranty_exclusions']) if (!(key in t)) invalid();
      try {
        const item = normalizeItem({ business_id: businessId, job_id: uuid(t.id), operation_key: uuid(t.id), kind: 'service',
          name: t.name, description: t.description, unit_price_cents: t.unit_price_cents, warranty_months: t.warranty_months,
          warranty_coverage: t.warranty_coverage, warranty_exclusions: t.warranty_exclusions, quantity_milli: 1000, unit: 'servicio' });
        return { id: uuid(t.id), business_id: businessId, name: item.name, description: item.description, unit_price_cents: item.unit_price_cents,
          warranty_months: item.warranty_months, warranty_coverage: item.warranty_coverage, warranty_exclusions: item.warranty_exclusions };
      } catch { return invalid(); }
    });
  }
  async home(actorId: string, businessId: string, cursor: HomeCursor | null = null, signal?: AbortSignal): Promise<HomeSummary> {
    await this.authorize(actorId, businessId, signal);
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if (cursor && !validHomeCursor(cursor)) invalid();
    if (!this.port.rpc) throw new WorkshopReadError('SETUP_REQUIRED');
    let response;
    try { response = await this.port.rpc('read_workshop_home', { business_id: businessId, cursor }, signal); }
    catch { throw new WorkshopReadError('UNAVAILABLE'); }
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if (response.error) throw new WorkshopReadError(response.error.message === 'ACCESS_DENIED' || response.error.message === 'AUTH_REQUIRED' ? 'NO_ACCESS' :
      response.error.code === '42501' || response.error.code === '42883' || response.error.code?.startsWith('PGRST2') ? 'SETUP_REQUIRED' : 'UNAVAILABLE');
    const value = record(response.data), counts = record(value.counts);
    if (value.business_id !== businessId || !isCalendarDate(value.day) || (cursor && cursor.day !== value.day)) invalid();
    const integer = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    if (!integer(value.total) || !integer(value.priority_count) || !homeStatuses.every(s => integer(counts[s])) || Object.keys(counts).length !== 6) invalid();
    if (homeStatuses.reduce((total, s) => total + (counts[s] as number), 0) !== value.total || (value.priority_count as number) > (value.total as number) - (counts.delivered as number) - (counts.cancelled as number)) invalid();
    const items = array(value.items).map(row => decodeJob(row, businessId));
    if (items.length > 20 || items.length > (value.priority_count as number) || new Set(items.map(i => i.job.id)).size !== items.length) invalid();
    const keys = items.map(i => { if (i.job.planned_delivery_date !== null && !isCalendarDate(i.job.planned_delivery_date)) invalid(); return cursorForJob(i.job, value.day as string) ?? invalid(); });
    if (keys.some((k, i) => i > 0 && compareHomeCursors(keys[i - 1], k) >= 0 || cursor && compareHomeCursors(cursor, k) >= 0)) invalid();
    const next = value.next_cursor;
    if (!cursor && (items.length !== Math.min(20, value.priority_count as number) || (next !== null) !== ((value.priority_count as number) > 20))) invalid();
    if (next !== null && (!validHomeCursor(next) || items.length !== 20 || next.day !== value.day || compareHomeCursors(next, keys.at(-1)!) !== 0)) invalid();
    return { business_id: businessId, day: value.day as string, total: value.total as number, counts: counts as Record<JobStatus, number>, priority_count: value.priority_count as number, items, next_cursor: next as HomeCursor | null };
  }
  async payments(actorId:string,businessId:string,jobId:string,signal?:AbortSignal){
    uuid(jobId);await this.authorize(actorId,businessId,signal);
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(!this.port.rpc)throw new WorkshopReadError('SETUP_REQUIRED');
    let response;try{response=await this.port.rpc('read_job_payments',{business_id:businessId,job_id:jobId},signal);}catch{throw new WorkshopReadError('UNAVAILABLE');}
    if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
    if(response.error)throw new WorkshopReadError(response.error.message==='ACCESS_DENIED'||response.error.message==='AUTH_REQUIRED'?'NO_ACCESS':response.error.message==='REFERENCE_UNAVAILABLE'?'NOT_FOUND':['42501','42883'].includes(response.error.code??'')||response.error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'UNAVAILABLE');
    try{return decodePaymentSummary(response.data,businessId,jobId);}catch{throw new WorkshopReadError('INVALID_DATA');}
  }
  async followup(actorId: string, businessId: string, jobId: string, signal?: AbortSignal) {
    uuid(jobId); await this.authorize(actorId, businessId, signal);
    const rows = await this.rows('jobs', { select: 'id,business_id,version,status,planned_delivery_date,delivered_on,created_at', equals: { id: jobId, business_id: businessId }, limit: 2 }, signal);
    if (!rows.length) throw new WorkshopReadError('NOT_FOUND');
    if (rows.length !== 1) invalid();
    const row = record(rows[0]);
    if (row.id !== jobId || row.business_id !== businessId) invalid();
    try { return decodeFollowupState({ job_id: row.id, job_version: row.version, status: row.status, planned_delivery_date: row.planned_delivery_date, delivered_on: row.delivered_on, created_at: row.created_at }); }
    catch { return invalid(); }
  }
  async customers(actorId: string, businessId: string, term = '', signal?: AbortSignal) {
    await this.authorize(actorId, businessId, signal);
    const rows = await this.rows('customers', { select: CUSTOMER_SELECT, equals: { business_id: businessId },
      isNull: ['archived_at'], search: { columns: ['name', 'phone'], term: term.trim().slice(0, 200) },
      order: [{ column: 'name', ascending: true }, { column: 'id', ascending: true }], limit: 51 }, signal);
    const items = rows.slice(0, 50).map(row => decodeCustomer(record(row), businessId));
    if (items.some(item => item.archived_at !== null)) invalid();
    return { items, truncated: rows.length > 50 };
  }
  async vehicles(actorId: string, businessId: string, term = '', signal?: AbortSignal, customerId?: string) {
    await this.authorize(actorId, businessId, signal);
    if (customerId) uuid(customerId);
    const rows = await this.rows(customerId ? 'customer_vehicle_options' : 'vehicles', { select: VEHICLE_SELECT + (customerId ? ',last_received_at' : ''), equals: { business_id: businessId, ...(customerId ? { customer_id: customerId } : {}) },
      isNull: ['archived_at'], search: { columns: ['description', 'plate'], term: term.trim().slice(0, 200) },
      order: customerId ? [{ column: 'last_received_at', ascending: false, nullsFirst: false }, { column: 'created_at', ascending: true }, { column: 'id', ascending: true }] : [{ column: 'description', ascending: true }, { column: 'id', ascending: true }], limit: 51 }, signal);
    const items = rows.slice(0, 50).map(row => ({ ...decodeVehicle(record(row), businessId), ...(customerId ? { last_received_at: record(row).last_received_at === null ? null : timestamp(record(row).last_received_at) } : {}) }));
    if (items.some(item => item.archived_at !== null || (customerId && item.customer_id !== customerId))) invalid();
    return { items, truncated: rows.length > 50 };
  }
  async customer(actorId:string,businessId:string,id:string,signal?:AbortSignal) {
    uuid(id);await this.authorize(actorId,businessId,signal);
    const rows=await this.rows('customers',{select:CUSTOMER_SELECT,equals:{business_id:businessId,id},limit:2},signal);
    if(rows.length!==1)throw new WorkshopReadError('NOT_FOUND');
    const result=decodeCustomer(record(rows[0]),businessId);if(result.id!==id)invalid();return result;
  }
  async list(actorId: string, businessId: string, cursor: JobPage['next_cursor'] = null, signal?: AbortSignal, status?: JobStatus, filter?:{customerId:string;vehicleId?:string}): Promise<JobPage> {
    await this.authorize(actorId, businessId, signal);
    if (status && !statuses.includes(status)) invalid();
    if (cursor) { uuid(cursor.id); timestamp(cursor.created_at); }
    if(filter){uuid(filter.customerId);if(filter.vehicleId)uuid(filter.vehicleId);}
    const select=filter?.vehicleId?JOB_SELECT.replace('vehicle_detail:job_vehicle_details(', 'vehicle_detail:job_vehicle_details!inner('):JOB_SELECT;
    const rows = await this.rows('jobs', { select, equals: { business_id: businessId, ...(status ? { status } : {}),...(filter?{customer_id:filter.customerId}:{}),...(filter?.vehicleId?{'vehicle_detail.vehicle_id':filter.vehicleId}:{}) }, limit: 21,
      order: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }], after: cursor }, signal);
    if (rows.length > 21) invalid();
    // Validate the lookahead too: it determines whether another page exists.
    const decoded = rows.map(row => decodeJob(row, businessId));
    if (status && decoded.some(item => item.job.status !== status)) invalid();
    if(filter && decoded.some(item=>item.customer.id!==filter.customerId||(filter.vehicleId && item.vehicle.id!==filter.vehicleId)))invalid();
    let previous = cursor;
    for (const item of decoded) {
      const next = { id: item.job.id, created_at: item.job.created_at };
      if (previous && (preciseTimestamp(next.created_at) > preciseTimestamp(previous.created_at)
        || preciseTimestamp(next.created_at) === preciseTimestamp(previous.created_at) && next.id.toLowerCase() >= previous.id.toLowerCase())) invalid();
      previous = next;
    }
    if (new Set(decoded.map(item => item.job.id.toLowerCase())).size !== decoded.length) invalid();
    const items = decoded.slice(0, 20);
    const last = items.at(-1)?.job;
    return { items, next_cursor: rows.length > 20 && last ? { id: last.id, created_at: last.created_at } : null };
  }
  async detail(actorId: string, businessId: string, jobId: string, signal?: AbortSignal): Promise<JobDetail> {
    uuid(jobId); await this.authorize(actorId, businessId, signal);
    const rows = await this.rows('jobs', { select: JOB_SELECT, equals: { business_id: businessId, id: jobId }, limit: 2 }, signal);
    if (!rows.length) throw new WorkshopReadError('NOT_FOUND');
    if (rows.length !== 1) invalid();
    const detail = decodeJob(rows[0], businessId);
    if (detail.job.id !== jobId) invalid();
    const events = await this.rows('job_events', { select: 'id,business_id,job_id,event_type,actor_user_id,occurred_at,job_version,reason,data',
      equals: { business_id: businessId, job_id: jobId }, order: [{ column: 'occurred_at', ascending: true }, { column: 'id', ascending: true }], limit: 601 }, signal);
    if (events.length > 600) invalid(); // History must not be silently truncated.
    detail.events = events.map(value => {
      const e = record(value);
      if (e.job_id !== jobId || !['job_received', 'job_details_updated'].includes(e.event_type as string) || !Number.isInteger(e.job_version) || (e.job_version as number) < 1) invalid();
      return { ...tenant(e, businessId), job_id: jobId, event_type: e.event_type as JobEvent['event_type'],
        actor_user_id: uuid(e.actor_user_id), occurred_at: timestamp(e.occurred_at), job_version: e.job_version as number,
        reason: nullable(e.reason), data: record(e.data) as JobEvent['data'] };
    });
    return detail;
  }
}
