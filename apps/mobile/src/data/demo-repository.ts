import { normalizeItem } from '../domain/job-items';
import { canonicalRequest, normalizeRequest } from '../domain/request';
import { DomainError, type Customer, type DemoSession, type JobDetail,
  type JobPage, type ReceiveResult, type ReceptionRepository, type Vehicle } from '../domain/types';
import { clone, createSeed, linkLegacyVehicles, type DemoSnapshot } from './seed';
import { SerialQueue, type KeyValueStorage } from './storage';
import type { BusinessAccess } from '../domain/access';

export const SNAPSHOT_KEY = 'work-tracking:demo:snapshot:v1';
type Dependencies = {
  storage: KeyValueStorage; uuid(): string; now(): string; hash(value: string): Promise<string>;
};
export class DemoRepository implements ReceptionRepository {
  private snapshot: DemoSnapshot = createSeed();
  private loaded = false;
  private queue = new SerialQueue();
  constructor(private deps: Dependencies) {}

  async initialize(): Promise<void> {
    await this.queue.run(async () => { this.snapshot = await this.readStored(); this.loaded = true; });
  }
  private async readStored(): Promise<DemoSnapshot> {
    try {
      const raw = await this.deps.storage.getItem(SNAPSHOT_KEY);
      if (raw === null) {
        const fresh = createSeed();
        await this.deps.storage.setItem(SNAPSHOT_KEY, JSON.stringify({ schema_version: 1, tables: fresh }));
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (parsed.schema_version !== 1 || !parsed.tables ||
        Object.keys(createSeed()).some(key => !Array.isArray(parsed.tables[key]))) throw Error();
      if (parsed.tables.job_items !== undefined && !Array.isArray(parsed.tables.job_items)) throw Error();
      return linkLegacyVehicles(parsed.tables as DemoSnapshot);
    } catch { throw new DomainError('STORAGE_ERROR'); }
  }
  private authorize(session: DemoSession, state = this.snapshot): void {
    if (!this.loaded) throw new DomainError('STORAGE_ERROR');
    if (!session.actor_id) throw new DomainError('AUTH_REQUIRED');
    const business = state.businesses.find(b => b.id === session.business_id && b.industry === 'workshop');
    const member = state.business_members.find(m => m.business_id === session.business_id &&
      m.user_id === session.actor_id && m.is_active);
    if (!business || !member) throw new DomainError('ACCESS_DENIED');
  }
  async accesses(actorId: string): Promise<BusinessAccess[]> {
    return this.queue.run(async () => {
      if (!this.loaded) throw new DomainError('STORAGE_ERROR');
      this.snapshot = await this.readStored();
      return this.snapshot.businesses.flatMap(b => {
        const member = this.snapshot.business_members.find(m => m.business_id === b.id &&
          m.user_id === actorId && m.is_active && (m.role === 'owner' || m.role === 'operator'));
        return b.industry === 'workshop' && member ?
          [{ id: b.id, name: b.name, role: member.role as BusinessAccess['role'] }] : [];
      });
    });
  }
  customers(session: DemoSession, query = ''): Customer[] {
    this.authorize(session);
    const q = query.trim().toLocaleLowerCase('es');
    return clone(this.snapshot.customers.filter(c => c.business_id === session.business_id &&
      !c.archived_at && (c.name + ' ' + (c.phone ?? '')).toLocaleLowerCase('es').includes(q)));
  }
  vehicles(session: DemoSession, query = '', customerId?: string): Vehicle[] {
    this.authorize(session);
    const q = query.trim().toLocaleLowerCase('es');
    return clone(this.snapshot.vehicles.filter(v => v.business_id === session.business_id &&
      !v.archived_at && (!customerId || v.customer_id === customerId) && (v.description + ' ' + (v.plate ?? '')).toLocaleLowerCase('es').includes(q)).map(v => ({ ...v, last_received_at: this.snapshot.jobs
      .filter(j => j.customer_id === v.customer_id && j.business_id === v.business_id && this.snapshot.job_vehicle_details.some(d => d.job_id === j.id && d.vehicle_id === v.id && d.business_id === v.business_id))
      .map(j => j.created_at).sort().at(-1) ?? null })).sort((a,b) => (b.last_received_at ?? '').localeCompare(a.last_received_at ?? '') || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)));
  }
  detail(session: DemoSession, id: string): JobDetail {
    this.authorize(session);
    const job = this.snapshot.jobs.find(j => j.id === id && j.business_id === session.business_id);
    const link = this.snapshot.job_vehicle_details.find(l => l.job_id === id && l.business_id === session.business_id);
    const customer = this.snapshot.customers.find(c => c.id === job?.customer_id && c.business_id === session.business_id);
    const vehicle = this.snapshot.vehicles.find(v => v.id === link?.vehicle_id && v.business_id === session.business_id);
    if (!job || !customer || !vehicle) throw new DomainError('REFERENCE_UNAVAILABLE');
    const events = this.snapshot.job_events.filter(e => e.job_id === id && e.business_id === session.business_id)
      .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id));
    return clone({ job, customer, vehicle, events, items: (this.snapshot.job_items ?? []).filter(i => i.business_id === session.business_id && i.job_id === id) });
  }
  list(session: DemoSession, query = '', cursor?: JobPage['next_cursor']): JobPage {
    this.authorize(session);
    const q = query.trim().toLocaleLowerCase('es');
    const sorted = this.snapshot.jobs.filter(j => j.business_id === session.business_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
    const matching = sorted.filter(j => !cursor || j.created_at < cursor.created_at ||
      (j.created_at === cursor.created_at && j.id < cursor.id))
      .map(j => this.detail(session, j.id))
      .filter(d => (d.customer.name + ' ' + d.vehicle.description + ' ' + (d.vehicle.plate ?? '') +
        ' ' + d.job.intake_reason).toLocaleLowerCase('es').includes(q));
    const items = matching.slice(0, 20);
    const last = items.at(-1)?.job;
    return { items, next_cursor: matching.length > 20 && last ? { created_at: last.created_at, id: last.id } : null };
  }
  receive(session: DemoSession, input: unknown): Promise<ReceiveResult> {
    return this.queue.run(async () => {
      // Re-read after a possibly lost storage response; never silently reset a corrupt snapshot.
      const state = await this.readStored();
      this.authorize(session, state);
      const request = normalizeRequest(input);
      if (request.business_id !== session.business_id) throw new DomainError('ACCESS_DENIED');
      const hash = await this.deps.hash(canonicalRequest(request));
      const receipt = state.operation_receipts.find(r => r.business_id === session.business_id &&
        r.actor_user_id === session.actor_id && r.operation_type === 'receive_job' &&
        r.operation_key === request.operation_key);
      if (receipt) {
        if (receipt.request_hash !== hash) throw new DomainError('IDEMPOTENCY_CONFLICT');
        this.snapshot = state;
        this.detail(session, receipt.result.job_id);
        return { ok: true, data: clone(receipt.result), replayed: true };
      }
      const next = clone(state);
      const now = this.deps.now();
      const audit = { created_at: now, updated_at: now, created_by: session.actor_id!,
        updated_by: session.actor_id!, version: 1 };
      let customer: Customer;
      if (request.customer.mode === 'existing') {
        const reference = next.customers.find(c => c.id === (request.customer as { id: string }).id &&
          c.business_id === session.business_id && !c.archived_at);
        if (!reference) throw new DomainError('REFERENCE_UNAVAILABLE');
        customer = reference;
      } else {
        const { mode, ...fields } = request.customer;
        customer = { ...audit, ...fields, id: this.deps.uuid(), business_id: session.business_id,
          phone: fields.phone ?? null, address: fields.address ?? null,
          internal_note: fields.internal_note ?? null, archived_at: null };
        next.customers.push(customer);
      }
      let vehicle: Vehicle;
      if (request.vehicle.mode === 'existing') {
        const reference = next.vehicles.find(v => v.id === (request.vehicle as { id: string }).id &&
          v.business_id === session.business_id && !v.archived_at);
        if (!reference || reference.customer_id !== customer.id) throw new DomainError('REFERENCE_UNAVAILABLE');
        vehicle = reference;
      } else {
        const { mode, ...fields } = request.vehicle;
        vehicle = { ...audit, ...fields, id: this.deps.uuid(), business_id: session.business_id,
          customer_id: customer.id, brand: fields.brand ?? null, model: fields.model ?? null, plate: fields.plate ?? null,
          internal_note: fields.internal_note ?? null, archived_at: null };
        next.vehicles.push(vehicle);
      }
      const jobId = this.deps.uuid();
      next.jobs.push({ ...audit, id: jobId, business_id: session.business_id, customer_id: customer.id,
        intake_reason: request.intake_reason, diagnosis: null, status: 'new',
        internal_note: request.internal_note ?? null, estimated_duration_minutes: request.estimated_duration_minutes ?? null,
        planned_delivery_date: request.planned_delivery_date ?? null });
      next.job_vehicle_details.push({ business_id: session.business_id, job_id: jobId, vehicle_id: vehicle.id });
      const ids: string[] = [];
      for (const service of request.requested_services ?? []) {
        // Local mode has no template catalog; never accept an unverified reference.
        if (service.service_template_id) throw new DomainError('REFERENCE_UNAVAILABLE', 'requested_services');
        const id = this.deps.uuid(); ids.push(id);
        const { operation_key, save_template, ...item } = normalizeItem({ ...service, business_id: session.business_id, job_id: jobId, operation_key: id, kind: 'service', quantity_milli: 1000, unit: 'servicio' });
        (next.job_items ??= []).push({ ...item, id, created_at: now, created_by: session.actor_id!, service_status: 'requested' });
      }
      next.job_events.push({ id: this.deps.uuid(), business_id: session.business_id, job_id: jobId,
        actor_user_id: session.actor_id!, occurred_at: now, job_version: 1, reason: null,
        event_type: 'job_received', data: { customer_id: customer.id, vehicle_id: vehicle.id } });
      const result: ReceiveResult['data'] = { job_id: jobId, customer_id: customer.id, vehicle_id: vehicle.id,
        job_version: 1, status: 'new', ...(ids.length ? { requested_service_ids: ids } : {}) };
      next.operation_receipts.push({ id: this.deps.uuid(), business_id: session.business_id,
        actor_user_id: session.actor_id!, operation_type: 'receive_job', operation_key: request.operation_key,
        request_hash: hash, result, created_at: now });
      try { await this.deps.storage.setItem(SNAPSHOT_KEY, JSON.stringify({ schema_version: 1, tables: next })); }
      catch { throw new DomainError('STORAGE_ERROR'); }
      this.snapshot = next;
      return { ok: true, data: clone(result), replayed: false };
    });
  }
}
