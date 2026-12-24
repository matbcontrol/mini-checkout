import type { Totals } from '../../../shared/api';
import { formatPrice } from '../formatPrice';

export function TotalsList({ totals }: { totals: Totals }) {
  return (
    <dl className="totals">
      <dt>Subtotal</dt>
      <dd>{formatPrice(totals.subtotalCents)}</dd>
      <dt>Shipping</dt>
      <dd>{totals.shippingCents === 0 ? 'Free' : formatPrice(totals.shippingCents)}</dd>
      <dt className="total">Total</dt>
      <dd className="total">{formatPrice(totals.totalCents)}</dd>
    </dl>
  );
}
