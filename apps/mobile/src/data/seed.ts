import type { JobItem } from '../domain/job-items';
import fixture from '../../../../fixtures/receiving-demo.json';
import type { Customer, Job, JobEvent, ReceiveResult, Vehicle } from '../domain/types';

type Receipt = {
  id: string; business_id: string; actor_user_id: string; operation_type: 'receive_job';
  operation_key: string; request_hash: string; result: ReceiveResult['data']; created_at: string;
};
export type DemoSnapshot = {
  businesses: typeof fixture.tables.businesses;
  business_members: typeof fixture.tables.business_members;
  customers: Customer[]; vehicles: Vehicle[]; jobs: Job[]; job_events: JobEvent[];
  job_vehicle_details: typeof fixture.tables.job_vehicle_details;
  operation_receipts: Receipt[]; job_items?: JobItem[];
};
export const demoActors = fixture.mock_actors;
export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
// Normalize old local snapshots; canonical fixture JSON is left unchanged.
type LegacySnapshot = Omit<DemoSnapshot, 'vehicles'> & {
  vehicles: (Omit<Vehicle, 'customer_id'> & { customer_id?: string | null })[];
};
export function linkLegacyVehicles(state: LegacySnapshot): DemoSnapshot {
  return { ...state, vehicles: state.vehicles.map(vehicle => {
    if (vehicle.customer_id !== undefined) return { ...vehicle, customer_id: vehicle.customer_id };
    const jobs = state.job_vehicle_details.filter(d => d.business_id === vehicle.business_id && d.vehicle_id === vehicle.id)
      .flatMap(d => state.jobs.filter(j => j.business_id === d.business_id && j.id === d.job_id));
    const clients = [...new Set(jobs.map(j => j.customer_id))];
    return { ...vehicle, customer_id: clients.length === 1 ? clients[0]! : null };
  }) };
}
export const createSeed = (): DemoSnapshot => linkLegacyVehicles(clone(fixture.tables) as LegacySnapshot);
