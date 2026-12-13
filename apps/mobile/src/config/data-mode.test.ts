import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readDataConfig } from './data-mode';

test('demo is explicit and needs no credentials', () => {
  assert.deepEqual(readDataConfig('demo'), { mode: 'demo' });
});
test('missing/unknown mode and incomplete real config fail instead of selecting mocks', () => {
  for (const mode of [undefined, '', 'unknown', 'supabase']) assert.throws(() => readDataConfig(mode));
  assert.throws(() => readDataConfig('supabase', 'not-a-url', 'sb_publishable_placeholder'));
  assert.throws(() => readDataConfig('supabase', 'https://example.invalid', 'sb_secret_not_allowed'));
});
test('valid public config selects real target, never demo', () => {
  assert.equal(readDataConfig('supabase', 'https://example.invalid', 'sb_publishable_placeholder').mode, 'supabase');
});
