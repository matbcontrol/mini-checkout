import { expect, test } from 'vitest';
import { calculateTotals } from '../shared/pricing';

test('adds up the lines and the flat shipping price', () => {
  const totals = calculateTotals([{ lineTotalCents: 3800 }, { lineTotalCents: 4199 }]);
  expect(totals).toEqual({ subtotalCents: 7999, shippingCents: 600, totalCents: 8599 });
});

test('ships for free from a subtotal of exactly 80.00', () => {
  const totals = calculateTotals([{ lineTotalCents: 8000 }]);
  expect(totals).toEqual({ subtotalCents: 8000, shippingCents: 0, totalCents: 8000 });
});

test('charges nothing for an empty cart', () => {
  expect(calculateTotals([])).toEqual({ subtotalCents: 0, shippingCents: 0, totalCents: 0 });
});
