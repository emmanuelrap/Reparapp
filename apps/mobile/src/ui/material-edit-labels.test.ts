import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = readFileSync(new URL('./MaterialEditor.tsx', import.meta.url), 'utf8');
test('material editing keeps compact labels with contextual helpers', () => {
  for (const value of ["field('price','Precio unitario',14,true,'Precio al cliente, en MXN.')", "field('cost','Costo unitario',14,true,'Costo de compra interno, en MXN.')", "field('purchasedOn','Fecha de compra',10,false,'Formato: AAAA-MM-DD.')", 'error={fieldError===key?validationMessages[key]:undefined} helper={helper}']) assert.ok(source.includes(value), value);
});
