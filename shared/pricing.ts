import type { Totals } from './api';

export const SHIPPING_CENTS = 600;
export const FREE_SHIPPING_FROM_CENTS = 8000;

export function calculateTotals(lines: { lineTotalCents: number }[]): Totals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const isFree = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_FROM_CENTS;
  const shippingCents = isFree ? 0 : SHIPPING_CENTS;
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}
