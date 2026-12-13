import type { JobStatus } from './types';
import { itemUuid } from './job-items';

// Product authority: docs/product-scope.md §6; API: docs/job-followup-contract.md.
export const jobTransitions: Record<JobStatus, readonly JobStatus[]> = {
  new: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['blocked', 'completed', 'cancelled'],
  blocked: ['in_progress', 'cancelled'],
  completed: ['delivered', 'in_progress', 'cancelled'],
  delivered: [], cancelled: ['new'],
};
export class FollowupError extends Error {
  constructor(public code: 'VALIDATION_ERROR' | 'INVALID_TRANSITION' | 'JOB_CLOSED', public field?: string) {
    super(code); this.name = 'FollowupError';
  }
}
export function isCalendarDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '0001-01-01' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function workshopDay(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export type FollowupRequest = {
  business_id: string; job_id: string; operation_key: string; expected_job_version: number;
} & ({ action: 'set_estimate'; planned_delivery_date: string | null } |
  { action: 'change_status'; status: JobStatus; reason: string | null; delivered_on: string | null });
const invalid = (field: string): never => { throw new FollowupError('VALIDATION_ERROR', field); };
export function normalizeFollowup(input: unknown): FollowupRequest {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid('request');
  const r = input as Record<string, unknown>;
  const common = ['business_id','job_id','operation_key','expected_job_version','action'];
  const fields = r.action === 'set_estimate' ? ['planned_delivery_date'] : r.action === 'change_status' ? ['status','reason','delivered_on'] : invalid('action');
  if (Object.keys(r).some(k => ![...common,...fields].includes(k))) invalid('request');
  for (const k of common.slice(0,3)) if (!itemUuid(r[k])) invalid(k);
  if (!Number.isSafeInteger(r.expected_job_version) || (r.expected_job_version as number) < 1 || (r.expected_job_version as number) >= 2147483647) invalid('expected_job_version');
  const base = { business_id: (r.business_id as string).toLowerCase(), job_id: (r.job_id as string).toLowerCase(), operation_key: (r.operation_key as string).toLowerCase(), expected_job_version: r.expected_job_version as number };
  if (r.action === 'set_estimate') {
    if (r.planned_delivery_date !== null && !isCalendarDate(r.planned_delivery_date)) invalid('planned_delivery_date');
    return { ...base, action: 'set_estimate', planned_delivery_date: r.planned_delivery_date as string | null };
  }
  if (typeof r.status !== 'string' || !Object.hasOwn(jobTransitions, r.status)) invalid('status');
  if (r.reason !== null && r.reason !== undefined && typeof r.reason !== 'string') invalid('reason');
  const reason = typeof r.reason === 'string' ? r.reason.trim() || null : null;
  if (reason && Array.from(reason).length > 2000) invalid('reason');
  const date = r.delivered_on ?? null;
  if (date !== null && !isCalendarDate(date)) invalid('delivered_on');
  if ((r.status === 'delivered') !== (date !== null)) invalid('delivered_on');
  return { ...base, action: 'change_status', status: r.status as JobStatus, reason, delivered_on: date as string | null };
}
export function requiresTransitionReason(from: JobStatus, to: JobStatus) {
  return from !== to && (to === 'blocked' || to === 'cancelled' || from === 'completed' && to === 'in_progress' || from === 'cancelled' && to === 'new');
}
// Server repeats these rules under job lock, after authorized receipt lookup.
export function validateFollowup(current: { status: JobStatus; receivedOn: string; deliveredOn: string | null }, request: FollowupRequest, today: string) {
  if (!isCalendarDate(today) || !isCalendarDate(current.receivedOn)) invalid('context');
  if (request.action === 'set_estimate') {
    if (current.status === 'delivered' || current.status === 'cancelled') throw new FollowupError('JOB_CLOSED');
    if (request.planned_delivery_date && request.planned_delivery_date < current.receivedOn) invalid('planned_delivery_date');
    return;
  }
  if (current.status !== request.status && !jobTransitions[current.status].includes(request.status)) throw new FollowupError('INVALID_TRANSITION');
  if (requiresTransitionReason(current.status, request.status) && !request.reason) invalid('reason');
  if (request.delivered_on && (request.delivered_on < current.receivedOn || request.delivered_on > today)) invalid('delivered_on');
  if (current.status === 'delivered' && request.delivered_on !== current.deliveredOn) throw new FollowupError('INVALID_TRANSITION');
}
export function estimatePriority(status: JobStatus, date: string | null, today: string): 'overdue' | 'today' | null {
  if (status === 'delivered' || status === 'cancelled' || !date) return null;
  return date < today ? 'overdue' : date === today ? 'today' : null;
}
