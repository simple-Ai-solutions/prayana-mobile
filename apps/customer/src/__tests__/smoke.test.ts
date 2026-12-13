import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedDate } from '../lib/packageTrip';
import { quoteRate } from '../lib/groupRates';

test('harness: phone-only modules load under the stubs', async () => {
  assert.equal(closedDate({}, '2027-01-10'), null);
  (globalThis as any).__calculatePrice = async () => ({ data: { subtotal: 10199, breakdown: { adults: { count: 1, pricePerPerson: 9999, total: 10199 } } } });
  assert.equal(await quoteRate('p1', { name: 'Std' }, null, 1), 9999);
});
