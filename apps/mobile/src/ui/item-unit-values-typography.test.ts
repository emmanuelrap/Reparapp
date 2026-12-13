import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';

const source=readFileSync(new URL('./JobItemsPanel.tsx',import.meta.url),'utf8');
test('unit price consultative metadata keeps its complete child expression',()=>{
  const child="Precio unitario: {item.unit_price_cents === null ? 'Pendiente' : money(item.unit_price_cents)}";
  assert.equal(source.split('<Text variant="bodySmall">'+child+'</Text>').length-1,1);
});
test('internal unit cost metadata keeps its complete child expression',()=>{
  const child="Costo unitario interno: {item.purchase_cost_cents === null ? 'Pendiente' : money(item.purchase_cost_cents)}";
  assert.equal(source.split('<Text variant="bodySmall">'+child+'</Text>').length-1,1);
});
test('existing metadata ramp remains 14/20',()=>{
  assert.equal(typography.bodySmall.fontSize,14);
  assert.equal(typography.bodySmall.lineHeight,20);
});
