import { strict as assert } from 'node:assert';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { DomainError, type DemoSession, type ReceiveRequest } from '../domain/types';
import { createSeed } from './seed';
import { DemoRepository, SNAPSHOT_KEY } from './demo-repository';
import type { KeyValueStorage } from './storage';

class MemoryStorage implements KeyValueStorage {
  values = new Map<string, string>();
  failBefore = false;
  failAfter = false;
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) {
    if (this.failBefore) { this.failBefore = false; throw Error('Injected storage failure'); }
    this.values.set(key, value);
    if (this.failAfter) { this.failAfter = false; throw Error('Injected lost response'); }
  }
  async removeItem(key: string) { this.values.delete(key); }
}
const seed = createSeed();
const session: DemoSession = { actor_id: seed.business_members[0].user_id, business_id: seed.businesses[0].id };
const sessionB: DemoSession = { actor_id: seed.business_members[2].user_id, business_id: seed.businesses[1].id };
const deps = (storage: MemoryStorage) => ({ storage, uuid: randomUUID, now: () => '2026-10-02T20:00:00.000Z',
  hash: async (text: string) => createHash('sha256').update(text).digest('hex') });
async function setup() {
  const storage = new MemoryStorage();
  const repo = new DemoRepository(deps(storage));
  await repo.initialize();
  return { storage, repo };
}
function request(): ReceiveRequest {
  return { business_id: session.business_id, operation_key: randomUUID(),
    customer: { mode: 'new', name: 'Prueba ficticia' },
    vehicle: { mode: 'new', description: 'Vehículo de prueba ficticio' }, intake_reason: 'Ruido reportado' };
}
const stored = (storage: MemoryStorage) => JSON.parse(storage.values.get(SNAPSHOT_KEY)!).tables;
const isError = (code: string) => (error: unknown) => error instanceof DomainError && error.code === code;

test('minimum reception creates matching customer/vehicle/job/event/receipt without payments', async () => {
  const { repo, storage } = await setup();
  const result = await repo.receive(session, request());
  const detail = repo.detail(session, result.data.job_id);
  assert.equal(detail.customer.phone, null);
  assert.equal(detail.job.diagnosis, null);
  assert.equal(detail.job.estimated_duration_minutes, null);
  assert.equal(detail.job.status, 'new');
  assert.equal(detail.events.length, 1);
  assert.equal(detail.events[0].data.vehicle_id, detail.vehicle.id);
  const state = stored(storage);
  assert.equal(state.jobs.length, seed.jobs.length + 1);
  assert.equal(state.operation_receipts.length, 1);
  assert.equal(state.operation_receipts[0].request_hash.length, 64);
  assert.equal(Object.hasOwn(state, 'payments'), false);
});
test('existing records remain unchanged and homonyms remain separate', async () => {
  const { repo, storage } = await setup();
  const before = stored(storage);
  await repo.receive(session, { ...request(), customer: { mode: 'existing', id: seed.vehicles[0].customer_id! },
    vehicle: { mode: 'existing', id: seed.vehicles[0].id } });
  assert.deepEqual(stored(storage).customers, before.customers);
  assert.deepEqual(stored(storage).vehicles, before.vehicles);
  assert.equal(repo.customers(session, 'Cliente Demo').length, 2);
  await repo.receive(session, { ...request(), customer: { mode: 'new', name: 'Cliente Demo' } });
  assert.equal(repo.customers(session, 'Cliente Demo').length, 3);
});
test('parallel retry yields one persisted effect and original IDs', async () => {
  const { repo, storage } = await setup();
  const r = request();
  const [first, second] = await Promise.all([repo.receive(session, r), repo.receive(session, r)]);
  assert.deepEqual(first.data, second.data);
  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.equal(stored(storage).jobs.length, seed.jobs.length + 1);
});
test('normalization produces the same hash for trimmed fields and empty optionals', async () => {
  const { repo } = await setup();
  const r = request();
  await repo.receive(session, r);
  const replay = await repo.receive(session, { ...r, intake_reason: '  Ruido reportado  ', internal_note: '' });
  assert.equal(replay.replayed, true);
});
test('same key with changed payload conflicts, without new rows', async () => {
  const { repo, storage } = await setup();
  const r = request();
  await repo.receive(session, r);
  const before = storage.values.get(SNAPSHOT_KEY);
  await assert.rejects(repo.receive(session, { ...r, intake_reason: 'Otro motivo' }), isError('IDEMPOTENCY_CONFLICT'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), before);
});
test('an explicit new intention can create another similar reception', async () => {
  const { repo, storage } = await setup();
  const r = request();
  await repo.receive(session, r);
  await repo.receive(session, { ...r, operation_key: randomUUID() });
  assert.equal(stored(storage).jobs.length, seed.jobs.length + 2);
});
test('another business cannot read or reference A', async () => {
  const { repo, storage } = await setup();
  assert.equal(repo.list(sessionB).items.length, 1);
  assert.throws(() => repo.detail(sessionB, seed.jobs[0].id), isError('REFERENCE_UNAVAILABLE'));
  const before = storage.values.get(SNAPSHOT_KEY);
  await assert.rejects(repo.receive(sessionB, { ...request(), business_id: sessionB.business_id,
    customer: { mode: 'existing', id: seed.customers[0].id } }), isError('REFERENCE_UNAVAILABLE'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), before);
});
test('a failed vehicle reference does not leave a newly created customer', async () => {
  const { repo, storage } = await setup();
  const before = storage.values.get(SNAPSHOT_KEY);
  await assert.rejects(repo.receive(session, { ...request(), vehicle: { mode: 'existing', id: seed.vehicles[2].id } }),
    isError('REFERENCE_UNAVAILABLE'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), before);
});
test('anonymous, absent and inactive members cannot read/write', async () => {
  const { repo } = await setup();
  for (const s of [
    { ...session, actor_id: null },
    { ...session, actor_id: '00000000-0000-4000-8000-000000000014' },
    { ...session, actor_id: '00000000-0000-4000-8000-000000000015' },
  ]) {
    const code = s.actor_id === null ? 'AUTH_REQUIRED' : 'ACCESS_DENIED';
    assert.throws(() => repo.list(s), isError(code));
    await assert.rejects(repo.receive(s, request()), isError(code));
  }
  await assert.rejects(repo.receive(session, { ...request(), business_id: sessionB.business_id }), isError('ACCESS_DENIED'));
});
test('invalid/unknown fields and ambiguous references produce no partial rows', async () => {
  const { repo, storage } = await setup();
  for (const input of [
    { ...request(), status: 'delivered' },
    { ...request(), actor_user_id: session.actor_id },
    { ...request(), intake_reason: '  ' },
    { ...request(), intake_reason: 'x'.repeat(2001) },
    { ...request(), customer: { mode: 'existing', id: seed.customers[0].id, name: 'Changed' } },
    { ...request(), estimated_duration_minutes: 0 },
    { ...request(), planned_delivery_date: '2026-02-30' },
  ]) {
    const before = storage.values.get(SNAPSHOT_KEY);
    await assert.rejects(repo.receive(session, input), isError('VALIDATION_ERROR'));
    assert.equal(storage.values.get(SNAPSHOT_KEY), before);
  }
});
test('storage failure rolls back the simulated snapshot; same intent then succeeds', async () => {
  const { repo, storage } = await setup();
  const r = request(); const before = storage.values.get(SNAPSHOT_KEY);
  storage.failBefore = true;
  await assert.rejects(repo.receive(session, r), isError('STORAGE_ERROR'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), before);
  assert.equal(repo.list(session).items.length, 2);
  const result = await repo.receive(session, r);
  assert.equal(result.replayed, false);
  assert.equal(stored(storage).operation_receipts.length, 1);
});
test('lost storage response recovers committed effect with original intent', async () => {
  const { repo, storage } = await setup();
  const r = request();
  storage.failAfter = true;
  await assert.rejects(repo.receive(session, r), isError('STORAGE_ERROR'));
  const result = await repo.receive(session, r);
  assert.equal(result.replayed, true);
  assert.equal(stored(storage).jobs.length, seed.jobs.length + 1);
});
test('persisted snapshot and receipt survive repository reconstruction', async () => {
  const { repo, storage } = await setup();
  const r = request(); const original = await repo.receive(session, r);
  const restarted = new DemoRepository(deps(storage)); await restarted.initialize();
  const replay = await restarted.receive(session, r);
  assert.deepEqual(replay.data, original.data);
  assert.equal(restarted.detail(session, replay.data.job_id).job.intake_reason, r.intake_reason);
});
test('replay reauthorizes membership and does not restore old job data', async () => {
  const { repo, storage } = await setup();
  const r = request(); const original = await repo.receive(session, r);
  const state = stored(storage);
  const job = state.jobs.find((j: { id: string }) => j.id === original.data.job_id);
  job.version = 2; job.internal_note = 'Cambio ficticio posterior';
  await storage.setItem(SNAPSHOT_KEY, JSON.stringify({ schema_version: 1, tables: state }));
  const replay = await repo.receive(session, r);
  assert.equal(replay.data.job_version, 1);
  assert.equal(repo.detail(session, replay.data.job_id).job.version, 2);
  state.business_members[0].is_active = false;
  await storage.setItem(SNAPSHOT_KEY, JSON.stringify({ schema_version: 1, tables: state }));
  await assert.rejects(repo.receive(session, r), isError('ACCESS_DENIED'));
});
test('stable pagination/search and returned copies do not mutate saved data', async () => {
  const { repo } = await setup();
  for (let i = 0; i < 22; i++) await repo.receive(session, request());
  const first = repo.list(session);
  assert.equal(first.items.length, 20); assert.ok(first.next_cursor);
  const second = repo.list(session, '', first.next_cursor);
  assert.equal(second.items.length, 4);
  assert.equal(new Set([...first.items, ...second.items].map(d => d.job.id)).size, 24);
  const matching = repo.list(session, 'Ruido reportado');
  assert.equal(matching.items.length, 20);
  first.items[0].customer.name = 'Mutated outside';
  assert.notEqual(repo.detail(session, first.items[0].job.id).customer.name, 'Mutated outside');
});
test('corrupt storage is not replaced silently with fixture data', async () => {
  const { repo, storage } = await setup();
  storage.values.set(SNAPSHOT_KEY, '{broken');
  await assert.rejects(repo.initialize(), isError('STORAGE_ERROR'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), '{broken');
});


test('vehicles bind to client, filter choices and reject different client in same workshop', async () => {
  const { repo, storage } = await setup(); const first = await repo.receive(session, request());
  assert.equal(repo.detail(session, first.data.job_id).vehicle.customer_id, first.data.customer_id);
  const second = await repo.receive(session, { ...request(), customer: { mode: 'existing', id: first.data.customer_id } });
  const options = repo.vehicles(session, '', first.data.customer_id); assert.equal(options.length, 2);
  assert.ok(options.every(v => v.customer_id === first.data.customer_id));
  const before = storage.values.get(SNAPSHOT_KEY);
  await assert.rejects(repo.receive(session, { ...request(), customer: { mode: 'existing', id: seed.customers[0].id }, vehicle: { mode: 'existing', id: second.data.vehicle_id } }), isError('REFERENCE_UNAVAILABLE'));
  assert.equal(storage.values.get(SNAPSHOT_KEY), before);
});

test('local reception atomically keeps requested services and receipt IDs across lost response and reload',async()=>{
  const {repo,storage}=await setup();const r={business_id:session.business_id,operation_key:randomUUID(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Servicio',requested_services:[{name:'Aceite',unit_price_cents:0},{name:'Radiador'}]};
  storage.failAfter=true;await assert.rejects(repo.receive(session,r),{code:'STORAGE_ERROR'});
  const result=await repo.receive(session,r);assert.equal(result.replayed,true);assert.equal(result.data.requested_service_ids?.length,2);
  const other=new DemoRepository(deps(storage));await other.initialize();const detail=other.detail(session,result.data.job_id);
  assert.equal(detail.items?.length,2);assert.ok(detail.items?.every(i=>i.service_status==='requested'));assert.equal(detail.job.version,1);
  await assert.rejects(other.receive(session,{...r,requested_services:[{name:'Otro'}]}),{code:'IDEMPOTENCY_CONFLICT'});
});
