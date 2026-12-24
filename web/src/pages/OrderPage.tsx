import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import type { OrderStatus } from '../../../shared/api';
import { type ApiError, cancelOrder, getOrder, payOrder } from '../api';
import { LoadError } from '../components/LoadError';
import { TotalsList } from '../components/TotalsList';
import { formatPrice } from '../formatPrice';
import { useRequest } from '../useRequest';
import { NotFoundPage } from './NotFoundPage';

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: 'Waiting for payment. The prints are reserved for you.',
  paid: 'Paid. The prints are on their way.',
  cancelled: 'Cancelled. The prints are back in stock.',
};

export function OrderPage() {
  const { id = '' } = useParams();
  const loadOrder = useCallback((signal: AbortSignal) => getOrder(id, signal), [id]);
  const { data: order, setData: setOrder, error, reload } = useRequest(loadOrder);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const change = async (action: typeof payOrder | typeof cancelOrder) => {
    setBusy(true);
    setProblem('');
    try {
      setOrder(await action(id));
    } catch (error) {
      setProblem((error as ApiError).message);
      reload(); // The order may have been paid or cancelled in another tab.
    }
    setBusy(false);
  };

  if (error?.code === 'not_found') return <NotFoundPage />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!order) return <p>Loading the order…</p>;

  const { customer, items, number, status, totalCents } = order;
  return (
    <div className="order">
      <title>{`Order ${number}, Offcut`}</title>
      <h1>Order {number}</h1>
      <p role="status">{STATUS_TEXT[status]}</p>
      {problem && (
        <p role="alert" className="notice">
          {problem}
        </p>
      )}
      {status === 'pending' && (
        <div className="order-actions">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => change(payOrder)}
          >
            Pay {formatPrice(totalCents)}
          </button>
          <button type="button" disabled={busy} onClick={() => change(cancelOrder)}>
            Cancel order
          </button>
          <p className="muted">This is a demo, the payment is simulated.</p>
        </div>
      )}

      <ul className="order-items">
        {items.map((item) => (
          <li key={item.productId}>
            <span>
              {item.name}, {item.quantity} × {formatPrice(item.unitPriceCents)}
            </span>
            <span className="price">{formatPrice(item.lineTotalCents)}</span>
          </li>
        ))}
      </ul>
      <TotalsList totals={order} />

      <h2>Delivery</h2>
      <address>
        {customer.name}
        <br />
        {customer.address}
        <br />
        {customer.email}
      </address>
    </div>
  );
}
