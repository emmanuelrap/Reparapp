import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMotionPreference } from './motion-preference';

const tick = () => new Promise<void>(resolve => queueMicrotask(resolve));
function fixture() {
  let resolve!: (value: boolean) => void, reject!: (reason?: unknown) => void;
  const reads: Array<{ resolve: typeof resolve; reject: typeof reject }> = [];
  const changes: Array<(value: boolean) => void> = [];
  let stops = 0;
  const store = createMotionPreference({
    read: () => new Promise<boolean>((yes, no) => { reads.push({ resolve: yes, reject: no }); }),
    listen: changed => { changes.push(changed); return () => { ++stops; }; },
  });
  return { store, reads, changes, get stops() { return stops; } };
}

test('motion is static before the preference resolves, then follows the host', async () => {
  const f = fixture();
  assert.equal(f.store.getSnapshot(), true);
  assert.equal(f.store.getServerSnapshot(), true);
  let updates = 0;
  const off = f.store.subscribe(() => ++updates);
  f.reads[0].resolve(false); await tick();
  assert.equal(f.store.getSnapshot(), false);
  f.changes[0](true);
  assert.equal(f.store.getSnapshot(), true);
  f.changes[0](true);
  assert.equal(updates, 2);
  off();
});

test('many controls share one platform listener until the last unmount', async () => {
  const f = fixture(); let secondUpdates = 0;
  const a = f.store.subscribe(() => {}), b = f.store.subscribe(() => ++secondUpdates);
  assert.equal(f.changes.length, 1); assert.equal(f.reads.length, 1);
  a(); assert.equal(f.stops, 0);
  f.reads[0].resolve(false); await tick();
  assert.equal(secondUpdates, 1);
  b(); assert.equal(f.stops, 1); assert.equal(f.store.getSnapshot(), true);
});

test('an event wins over a stale initial query, in either direction', async () => {
  for (const event of [true, false]) {
    const f = fixture(), off = f.store.subscribe(() => {});
    f.changes[0](event); f.reads[0].resolve(!event); await tick();
    assert.equal(f.store.getSnapshot(), event); off();
  }
});

test('pending read and late callbacks cannot revive an unmounted or newer session', async () => {
  const f = fixture(); const a = f.store.subscribe(() => {}); a();
  const b = f.store.subscribe(() => {});
  f.changes[0](false); f.reads[0].resolve(false); await tick();
  assert.equal(f.store.getSnapshot(), true);
  f.reads[1].resolve(false); await tick();
  assert.equal(f.store.getSnapshot(), false); b();
  f.changes[1](false); assert.equal(f.store.getSnapshot(), true);
});

test('query failure stays static and a later host event can recover', async () => {
  const f = fixture(), off = f.store.subscribe(() => {});
  f.reads[0].reject(new Error('unavailable')); await tick(); await tick();
  assert.equal(f.store.getSnapshot(), true);
  f.changes[0](false); assert.equal(f.store.getSnapshot(), false); off();
});

test('a stale failed query does not override a newer event', async () => {
  const f = fixture(), off = f.store.subscribe(() => {});
  f.changes[0](false); f.reads[0].reject(new Error('unavailable')); await tick(); await tick();
  assert.equal(f.store.getSnapshot(), false); off();
});

test('an unavailable host subscription fails closed without a query', () => {
  let reads = 0;
  const store = createMotionPreference({ read: async () => { ++reads; return false; }, listen: () => { throw Error('unsupported'); } });
  const off = store.subscribe(() => {});
  assert.equal(store.getSnapshot(), true); assert.equal(reads, 0); off();
});
