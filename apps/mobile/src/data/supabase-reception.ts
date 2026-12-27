import { DomainError, type DemoSession, type ErrorCode, type ReceiveResult } from '../domain/types';
import { normalizeRequest } from '../domain/request';
export interface ReceptionPort {
  actor(): Promise<string | null>;
  receive(request: ReturnType<typeof normalizeRequest>): Promise<{ data: unknown; error: { code?: string; message?: string; details?: string } | null }>;
}
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fields = ['requested_services', 'request', 'business_id', 'operation_key', 'customer', 'customer.mode', 'customer.id', 'customer.name', 'customer.phone', 'customer.address', 'customer.internal_note', 'vehicle', 'vehicle.mode', 'vehicle.id', 'vehicle.description', 'vehicle.brand', 'vehicle.model', 'vehicle.plate', 'vehicle.internal_note','vehicle.asset_kind','vehicle.serial_number', 'intake_reason', 'internal_note', 'estimated_duration_minutes', 'planned_delivery_date'];
export class SupabaseReceptionService {
  constructor(private port: ReceptionPort) {}
  async receive(session: DemoSession, input: unknown): Promise<ReceiveResult> {
    if (!session.actor_id) throw new DomainError('AUTH_REQUIRED');
    const request = normalizeRequest(input);
    if (request.business_id !== session.business_id) throw new DomainError('ACCESS_DENIED');
    try {
      if (await this.port.actor() !== session.actor_id) throw new DomainError('AUTH_REQUIRED');
      const { data, error } = await this.port.receive(request);
      const actorAfter = await this.port.actor();
      if (actorAfter !== session.actor_id) throw new DomainError(actorAfter ? 'SESSION_CHANGED' : 'AUTH_REQUIRED');
      if (error) {
        const known: ErrorCode[] = ['AUTH_REQUIRED', 'ACCESS_DENIED', 'VALIDATION_ERROR', 'REFERENCE_UNAVAILABLE', 'IDEMPOTENCY_CONFLICT', 'PLAN_REQUIRED'];
        if (error.code === 'P0001' && known.includes(error.message as ErrorCode)) throw new DomainError(error.message as ErrorCode, fields.includes(error.details ?? '') ? error.details : undefined);
        throw new DomainError(['PGRST202', '42883', '42501'].includes(error.code ?? '') ? 'OPERATION_UNAVAILABLE' : 'REMOTE_ERROR');
      }
      const result = data as ReceiveResult | null;
      if (!result || result.ok !== true || typeof result.replayed !== 'boolean' || !result.data ||
        !uuid(result.data.job_id) || !uuid(result.data.customer_id) || !uuid(result.data.vehicle_id) || result.data.job_version !== 1 || result.data.status !== 'new' ||
        (request.customer.mode === 'existing' && request.customer.id !== result.data.customer_id) ||
        (request.vehicle.mode === 'existing' && request.vehicle.id !== result.data.vehicle_id)) throw new DomainError('REMOTE_ERROR');
      const ids = result.data.requested_service_ids;
      const count = request.requested_services?.length ?? 0;
      if (count ? !Array.isArray(ids) || ids.length !== count || !ids.every(uuid) || new Set(ids).size !== count : ids !== undefined && (!Array.isArray(ids) || ids.length !== 0)) throw new DomainError('REMOTE_ERROR');
      return { ok: true, replayed: result.replayed, data: { job_id: result.data.job_id, customer_id: result.data.customer_id,
        vehicle_id: result.data.vehicle_id, job_version: 1, status: 'new', ...(count ? { requested_service_ids: ids } : {}) } };
    } catch (e) { throw e instanceof DomainError ? e : new DomainError('REMOTE_ERROR'); }
  }
}
