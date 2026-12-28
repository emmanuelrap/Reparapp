import assert from 'node:assert/strict';
import test from 'node:test';
import { featuredPlans, maxSelfServeLocations, monthlyPrice, perLocation } from './plans';

test('each extra workshop raises the total but lowers the price per workshop', () => {
  for (let n = 2; n <= maxSelfServeLocations; n++) {
    assert.ok(monthlyPrice(n)! > monthlyPrice(n - 1)!, `total ${n}`);
    assert.ok(perLocation(n)! < perLocation(n - 1)!, `per workshop ${n}`);
  }
});

test('more than the self-serve limit has no price and every featured plan has one', () => {
  assert.equal(monthlyPrice(maxSelfServeLocations + 1), null);
  for (const plan of featuredPlans) assert.ok(monthlyPrice(plan.locations));
});
