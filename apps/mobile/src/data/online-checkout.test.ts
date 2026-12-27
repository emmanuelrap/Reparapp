import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCheckoutInvoker, safeCheckoutUrl } from './online-checkout';
import { monthlyPriceByLocations } from '../domain/plans';

test('only Mercado Pago Mexico https checkout links are opened', () => {
  assert.equal(safeCheckoutUrl('https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_id=1'), 'https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_id=1');
  for (const bad of ['http://www.mercadopago.com.mx/x', 'https://mercadopago.com.mx.evil.example/x', 'https://evil.example/?u=mercadopago.com.mx', 'javascript:alert(1)', 42])
    assert.throws(() => safeCheckoutUrl(bad));
});

test('the app sends only the business and the number of workshops, never an amount', async () => {
  let sent: unknown;
  const checkout = createCheckoutInvoker(async (name, options) => { assert.equal(name, 'mp-checkout'); sent = options.body; return { data: { init_point: 'https://www.mercadopago.com.mx/p' }, error: null }; });
  await checkout({ business_id: 'b', locations: 3 });
  assert.deepEqual(sent, { business_id: 'b', locations: 3 });
  const refused = createCheckoutInvoker(async () => ({ data: null, error: { context: { status: 503 } } }));
  await assert.rejects(refused({ business_id: 'b', locations: 1 }), { code: 'UNAVAILABLE' });
});

test('the prices shown match the prices the server charges', () => {
  const sql = readFileSync(new URL('../../../../sql/38_cobro_mercado_pago.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/\((\d+),(\d+)00\)/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(Object.fromEntries(rows), monthlyPriceByLocations);
});
