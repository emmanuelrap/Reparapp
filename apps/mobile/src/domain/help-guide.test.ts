import assert from 'node:assert/strict';
import test from 'node:test';
import { helpTopics } from './help-guide';

test('every help topic has a unique key, a title and at least one step', () => {
  assert.equal(new Set(helpTopics.map(t => t.key)).size, helpTopics.length);
  for (const t of helpTopics) { assert.ok(t.title && t.summary); assert.ok(t.steps.length > 0); }
});

test('the guide names the real job statuses', () => {
  const text = helpTopics.flatMap(t => t.steps).join(' ');
  for (const status of ['Recibido', 'En proceso', 'Detenido', 'Terminado', 'Entregado', 'Cancelado']) assert.match(text, new RegExp(status));
});
