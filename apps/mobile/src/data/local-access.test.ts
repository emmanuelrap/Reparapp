import { strict as assert } from 'node:assert';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { AccessError, selectBusiness, type AppIdentity } from '../domain/access';
import { DraftStore, emptyFields, type Draft } from '../domain/draft';
import { DomainError } from '../domain/types';
import { DemoRepository, SNAPSHOT_KEY } from './demo-repository';
import { LocalAccessGateway, LOCAL_TEST_PASSWORD, localAccounts } from './local-access';
import { createSeed } from './seed';

async function setup() {
  const values = new Map<string, string>();
  const storage = { getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); } };
  const repository = new DemoRepository({ storage, uuid: randomUUID, now: () => new Date().toISOString(),
    hash: async text => createHash('sha256').update(text).digest('hex') });
  await repository.initialize();
  return { values, storage, repository, gateway: new LocalAccessGateway(id => repository.accesses(id)) };
}
const input = (identifier = 'propietario', password = LOCAL_TEST_PASSWORD) => ({ identifier, password });
const accessError = (code: string) => (error: unknown) => error instanceof AccessError && error.code === code;

test('username and email identify the same account, trim identifier and ignore case', async () => {
  const { gateway } = await setup();
  const username = await gateway.signIn(input('  PROPIETARIO '));
  assert.deepEqual(await gateway.signIn(input(' PROPIETARIO@TALLER.TEST ')), username);
  assert.equal(username.userId, localAccounts[0].userId);
  assert.deepEqual(username.businesses.map(b => b.id), [createSeed().businesses[0].id]);
});
test('unknown account and wrong, empty or padded password all reject without identity', async () => {
  const { gateway } = await setup();
  for (const data of [input(''), input('missing'), input('propietario', ''),
    input('propietario', 'wrong'), input('propietario', ' ' + LOCAL_TEST_PASSWORD)]) {
    await assert.rejects(gateway.signIn(data), accessError('INVALID_CREDENTIALS'));
  }
});
test('accounts with no membership and inactive membership cannot enter', async () => {
  const { gateway } = await setup();
  await assert.rejects(gateway.signIn(input('sin.acceso')), accessError('NO_ACCESS'));
  await assert.rejects(gateway.signIn(input('inactivo')), accessError('NO_ACCESS'));
});
test('operator B only receives B; choosing A is denied without changing actor', async () => {
  const { gateway, repository } = await setup();
  const identity = await gateway.signIn(input('operador.b'));
  assert.equal(identity.businesses.length, 1);
  assert.equal(identity.businesses[0].role, 'operator');
  const session = selectBusiness(identity, createSeed().businesses[1].id);
  assert.equal(session.actor_id, localAccounts[2].userId);
  assert.equal(repository.list(session).items.length, 1);
  assert.throws(() => selectBusiness(identity, createSeed().businesses[0].id), accessError('NO_ACCESS'));
});
test('multiple synthetic accesses select only authorized workshops and preserve identity', () => {
  const identity: AppIdentity = { ...localAccounts[0], businesses: [
    { id: 'first', name: 'First workshop', role: 'owner' },
    { id: 'second', name: 'Second workshop', role: 'operator' },
  ] };
  assert.deepEqual(selectBusiness(identity, 'second'), { actor_id: identity.userId, business_id: 'second' });
  assert.throws(() => selectBusiness(identity, 'third'), accessError('NO_ACCESS'));
});
test('returned accesses are detached from subsequent sign-ins', async () => {
  const { gateway } = await setup();
  const identity = await gateway.signIn(input());
  identity.businesses[0].name = 'Changed only in memory';
  identity.businesses.length = 0;
  assert.equal((await gateway.signIn(input())).businesses[0].name, createSeed().businesses[0].name);
});
test('sign-in checks current persisted membership, not just original seed', async () => {
  const { gateway, values } = await setup();
  await gateway.signIn(input());
  const stored = JSON.parse(values.get(SNAPSHOT_KEY)!);
  stored.tables.business_members[0].is_active = false;
  values.set(SNAPSHOT_KEY, JSON.stringify(stored));
  await assert.rejects(gateway.signIn(input()), accessError('NO_ACCESS'));
});
test('storage failure rejects sign-in without fallback or resetting data', async () => {
  const { gateway, values } = await setup();
  values.set(SNAPSHOT_KEY, 'corrupt');
  await assert.rejects(gateway.signIn(input()), e => e instanceof DomainError && e.code === 'STORAGE_ERROR');
  assert.equal(values.get(SNAPSHOT_KEY), 'corrupt');
});
test('sign-out preserves work and scoped drafts; no credentials or identity are persisted', async () => {
  const { gateway, repository, storage, values } = await setup();
  const identity = await gateway.signIn(input());
  const session = selectBusiness(identity, identity.businesses[0].id);
  const drafts = new DraftStore(storage);
  const draft: Draft = { schema_version: 1, actor_id: session.actor_id!, business_id: session.business_id,
    operation_key: randomUUID(), fields: emptyFields(), pending_request: null };
  await drafts.write(session, draft);
  const before = new Map(values);
  const jobs = repository.list(session);
  await gateway.signOut();
  assert.deepEqual(values, before);
  assert.deepEqual(repository.list(session), jobs);
  assert.deepEqual(await drafts.read(session), draft);
  const other = await gateway.signIn(input('operador'));
  assert.equal(await drafts.read(selectBusiness(other, other.businesses[0].id)), null);
  assert.ok([...values.values()].every(value => !value.includes(LOCAL_TEST_PASSWORD) && !value.includes('@taller.test')));
});
