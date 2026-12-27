import type { RequestedService } from './reception-services';
import type { JobItem } from './job-items';
// Contract: docs/first-slice-contract.md. These types do not define SQL.
export type Audit = {
  created_at: string; updated_at: string; created_by: string;
  updated_by: string; version: number;
};
export type Customer = Audit & {
  id: string; business_id: string; name: string; phone: string | null;
  address: string | null; internal_note: string | null; archived_at: string | null;
};
export type Vehicle = Audit & {
  asset_kind?: import('./repair-sectors').AssetKind; serial_number?: string | null;
  id: string; business_id: string; description: string; brand: string | null;
  model: string | null; plate: string | null; customer_id: string | null;
  last_received_at?: string | null;
  internal_note: string | null; archived_at: string | null;
};
export type Job = Audit & {
  id: string; business_id: string; customer_id: string; intake_reason: string;
  diagnosis: string | null; internal_note: string | null; status: JobStatus;
  estimated_duration_minutes: number | null; planned_delivery_date: string | null;
};
export type JobEvent = {
  id: string; business_id: string; job_id: string; actor_user_id: string;
  occurred_at: string; job_version: number; reason: string | null;
  event_type: 'job_received' | 'job_details_updated'; data: { customer_id?: string; vehicle_id?: string; action?: string; item_id?: string; kind?: string };
};
export type JobStatus = 'new' | 'in_progress' | 'blocked' | 'completed' | 'delivered' | 'cancelled';
export type CustomerInput = { mode: 'existing'; id: string } | {
  mode: 'new'; name: string; phone?: string | null; address?: string | null;
  internal_note?: string | null;
};
export type VehicleInput = { mode: 'existing'; id: string } | {
  asset_kind?: import('./repair-sectors').AssetKind; serial_number?: string | null;
  mode: 'new'; description: string; brand?: string | null; model?: string | null;
  plate?: string | null; internal_note?: string | null;
};
export type ReceiveRequest = {
  business_id: string; operation_key: string; customer: CustomerInput;
  vehicle: VehicleInput; intake_reason: string; internal_note?: string | null;
  estimated_duration_minutes?: number | null; planned_delivery_date?: string | null;
  requested_services?: RequestedService[];
};
export type ReceiveResult = {
  ok: true; replayed: boolean;
  data: { job_id: string; customer_id: string; vehicle_id: string; job_version: 1; status: 'new'; requested_service_ids?: string[] };
};
export type DemoSession = { actor_id: string | null; business_id: string };
export type JobDetail = { job: Job; customer: Customer; vehicle: Vehicle; events: JobEvent[]; items?: JobItem[] };
export type JobPage = { items: JobDetail[]; next_cursor: { created_at: string; id: string } | null };
export interface ReceptionRepository {
  customers(session: DemoSession, query?: string): Customer[];
  vehicles(session: DemoSession, query?: string, customerId?: string): Vehicle[];
  list(session: DemoSession, query?: string, cursor?: JobPage['next_cursor']): JobPage;
  detail(session: DemoSession, id: string): JobDetail;
  receive(session: DemoSession, request: unknown): Promise<ReceiveResult>;
}
export type ErrorCode = 'AUTH_REQUIRED' | 'SESSION_CHANGED' | 'ACCESS_DENIED' | 'VALIDATION_ERROR' |
  'REFERENCE_UNAVAILABLE' | 'IDEMPOTENCY_CONFLICT' | 'DRAFT_CONFLICT' | 'STORAGE_ERROR' | 'CONFIGURATION_ERROR' | 'REMOTE_ERROR' | 'OPERATION_UNAVAILABLE' | 'PLAN_REQUIRED';
export class DomainError extends Error {
  constructor(public readonly code: ErrorCode, public readonly field?: string) {
    super(code);
    this.name = 'DomainError';
  }
}
