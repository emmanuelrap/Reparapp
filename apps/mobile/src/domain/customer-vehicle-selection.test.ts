import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeReceptionField, defaultCustomerVehicle } from './customer-vehicle-selection';
import { emptyFields } from './draft';
import { createSeed } from '../data/seed';
const car = createSeed().vehicles[0]!;
const fields = { ...emptyFields(), customerMode: 'existing' as const, customerId: 'client-a', vehicleMode: 'existing' as const };
const options = [{ ...car, id: 'recent', customer_id: 'client-a' }, { ...car, id: 'older', customer_id: 'client-a' }];
test('client changes reset old vehicle and new vehicle fields, not intake details', () => {
  const next = changeReceptionField({ ...fields, vehicleId: 'old', description: 'Wrong car', plate: 'OLD', intakeReason: 'Noise' }, 'customerId', 'client-b');
  assert.equal(next.vehicleId, ''); assert.equal(next.description, ''); assert.equal(next.plate, ''); assert.equal(next.intakeReason, 'Noise');
  assert.equal(next.vehicleMode, 'existing');
});
test('new client clears saved vehicle and switches to new vehicle', () => {
  const next = changeReceptionField({ ...fields, vehicleId: 'old' }, 'customerMode', 'new');
  assert.equal(next.vehicleMode, 'new'); assert.equal(next.vehicleId, '');
});
test('matching resolved options default to the first server-ranked vehicle', () => {
  assert.equal(defaultCustomerVehicle(fields, options, 'client-a', false).vehicleId, 'recent');
});
test('empty resolved options permit new vehicle for this client', () => {
  assert.equal(defaultCustomerVehicle(fields, [], 'client-a', false).vehicleMode, 'new');
});
test('stale customer responses and mixed client lists cannot select a vehicle', () => {
  assert.equal(defaultCustomerVehicle(fields, options, 'client-b', false), fields);
  assert.equal(defaultCustomerVehicle(fields, [{ ...options[0]!, customer_id: 'client-b' }], 'client-a', false), fields);
});
test('manual/recovered selection and frozen intent are never overwritten', () => {
  const recovered = { ...fields, vehicleId: 'older' };
  assert.equal(defaultCustomerVehicle(recovered, options, 'client-a', false), recovered);
  assert.equal(defaultCustomerVehicle(fields, options, 'client-a', true), fields);
  const newCar = { ...fields, vehicleMode: 'new' as const, description: 'Captured car' };
  assert.equal(defaultCustomerVehicle(newCar, options, 'client-a', false), newCar);
});
test('reselecting the same client does not clear a captured vehicle', () => {
  const recovered = { ...fields, vehicleId: 'older' };
  assert.equal(changeReceptionField(recovered, 'customerId', 'client-a'), recovered);
});
