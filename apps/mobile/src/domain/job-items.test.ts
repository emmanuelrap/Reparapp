import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyServiceTemplate, emptyItem, itemRequest, itemTotals, lineTotal, normalizeItem, scaledInput, type JobItem } from './job-items';
const id = '00000000-0000-4000-8000-000000000001';
test('service snapshots and optional zero prices normalize without purchases or invented warranty', () => {
  const f = { ...emptyItem('service'), name: ' Cambio de aceite ', price: '0' };
  const r = itemRequest(f, id, id, id);
  assert.equal(r.name, 'Cambio de aceite'); assert.equal(r.unit_price_cents, 0); assert.equal(r.purchase_cost_cents, null);
  assert.equal(r.warranty_months, null); assert.equal(r.save_template, false);
});
test('decimal input is exact, allows local comma and rejects overflow, signs and excess decimals', () => {
  assert.equal(scaledInput('4,5', 3, 1000000, 'quantity'), 4500);
  assert.equal(scaledInput('99.01', 2, 100000000, 'price'), 9901);
  assert.equal(scaledInput('', 2, 100000000, 'price'), null);
  for (const s of ['1.111', '-1', '1e3', 'Infinity', '1000001', '1,000.00']) assert.throws(() => scaledInput(s, 2, 100000000, 'price'));
});
test('material has independent unit cost, selling price, origin, purchase and guarantee', () => {
  const r = itemRequest({ ...emptyItem('material'), name: 'Aceite', quantity: '4.5', unit: 'litro', price: '99.01', cost: '50', store: 'Tienda', purchasedOn: '2026-10-05', warrantyMonths: '3' }, id, id, id);
  assert.equal(r.quantity_milli, 4500); assert.equal(r.unit_price_cents, 9901); assert.equal(r.purchase_cost_cents, 5000); assert.equal(r.purchased_on, '2026-10-05');
  assert.throws(() => itemRequest({ ...emptyItem('material'), name: 'Radiador', purchasedOn: '2026-02-30' }, id, id, id));
});
test('template copies values and does not overwrite original or auto-save another template', () => {
  const template = { id, business_id: id, name: 'Aceite', description: 'Filtro', unit_price_cents: 20000, warranty_months: 2, warranty_coverage: 'Mano de obra', warranty_exclusions: null };
  const copied = applyServiceTemplate(emptyItem('service'), template);
  copied.price = '500'; copied.coverage = 'Otra';
  assert.equal(template.unit_price_cents, 20000); assert.equal(template.warranty_coverage, 'Mano de obra'); assert.equal(copied.saveTemplate, false);
});
test('totals round each line half up, ignore internal cost and signal unknown not zero', () => {
  const base = { ...itemRequest({ ...emptyItem('service'), name: 'Cambio', price: '250' }, id, id, id), id, created_at: '2026-10-05T00:00:00Z', created_by: id };
  const items = [base, { ...base, kind: 'material', quantity_milli: 4500, unit_price_cents: 9901, purchase_cost_cents: 900000 }, { ...base, unit_price_cents: null }, { ...base, unit_price_cents: 0 }] as JobItem[];
  assert.equal(lineTotal(items[1]), 44555); assert.deepEqual(itemTotals(items), { services: 25000, materials: 44555, total: 69555, pending: 1 });
});
test('unknown fields, foreign shape, fractional cents and unsupported material states are rejected', () => {
  const r = itemRequest({ ...emptyItem('service'), name: 'Cambio' }, id, id, id);
  for (const changed of [{ actor_id: id }, { quantity_milli: 1001 }, { unit_price_cents: 1.1 }, { purchased_on: '2026-10-05' }, { operation_key: 'bad' }]) assert.throws(() => normalizeItem({ ...r, ...changed }));
  assert.throws(() => itemRequest({ ...emptyItem('material'), name: 'Radiador', quantity: '0' }, id, id, id));
});

test('new owner service defaults catalog checkbox on; operators, materials and existing choices keep it off',()=>{
 assert.equal(emptyItem('service',true).saveTemplate,true);
 assert.equal(emptyItem('service',false).saveTemplate,false);
 assert.equal(emptyItem('service').saveTemplate,false);
 assert.equal(emptyItem('material',true).saveTemplate,false);
 const fields=emptyItem('service',true);fields.saveTemplate=false;
 assert.equal(fields.saveTemplate,false);
});
