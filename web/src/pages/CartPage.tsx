import { type FormEvent, useCallback, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { customerSchema, type Quote, type Shortage } from '../../../shared/api';
import { FREE_SHIPPING_FROM_CENTS } from '../../../shared/pricing';
import { ApiError, createOrder, getQuote } from '../api';
import type { CartAction } from '../cart';
import { useCart } from '../CartContext';
import { CartLine } from '../components/CartLine';
import { LoadError } from '../components/LoadError';
import { TotalsList } from '../components/TotalsList';
import { formatPrice } from '../formatPrice';
import { useRequest } from '../useRequest';

export function CartPage() {
  const { items } = useCart();
  return (
    <>
      <title>Cart, Offcut</title>
      <h1>Cart</h1>
      {items.length > 0 ? (
        <Checkout />
      ) : (
        <p>
          Your cart is empty. <Link to="/">Choose a print</Link>
        </p>
      )}
    </>
  );
}

const FIELDS = [
  { name: 'name', label: 'Name', type: 'text', autoComplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'address', label: 'Delivery address', type: 'text', autoComplete: 'street-address' },
] as const;

function Checkout() {
  const { items, dispatch } = useCart();
  const navigate = useNavigate();
  const loadQuote = useCallback((signal: AbortSignal) => getQuote(items, signal), [items]);
  const { data: quote, setData: setQuote, error, loading, reload } = useRequest(loadQuote);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ [field: string]: string[] | undefined }>({});
  const attempt = useRef({ body: '', key: '' });

  if (!quote) {
    return error ? <LoadError error={error} onRetry={reload} /> : <p>Loading the cart…</p>;
  }

  const changeCart = (action: CartAction) => {
    setNotice([]);
    dispatch(action);
  };

  const placeOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const customer = customerSchema.safeParse(form);
    if (!customer.success) {
      setFieldErrors(z.flattenError(customer.error).fieldErrors);
      document.getElementById(String(customer.error.issues[0]?.path[0]))?.focus();
      return;
    }
    setFieldErrors({});

    const order = { customer: customer.data, items, expectedTotalCents: quote.totalCents };
    // Sending the same order again, for example after a network failure, keeps its key,
    // and the server answers with the first result. Any change in the order makes a new key.
    const body = JSON.stringify(order);
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };

    setSubmitting(true);
    setNotice([]);
    try {
      const { id } = await createOrder(order, attempt.current.key);
      // Leave the page before clearing the cart, or it would flash "Your cart is empty".
      await navigate(`/orders/${id}`, { flushSync: true });
      dispatch({ type: 'clear' });
    } catch (error) {
      setSubmitting(false);
      if (!(error instanceof ApiError)) throw error;
      if (error.details.quote) {
        setNotice(describePriceChange(quote, error.details.quote));
        setQuote(error.details.quote);
      } else if (error.details.shortages) {
        setNotice(describeShortages(error.details.shortages));
        reload(); // The new quote marks the short lines.
      } else {
        setNotice([error.message]);
      }
    }
  };

  const outdated = loading || error !== null;
  return (
    <fieldset className={outdated ? 'checkout outdated' : 'checkout'} disabled={submitting}>
      <ul className="cart-lines">
        {items.map(({ productId, quantity }) => {
          const line = quote.lines.find((line) => line.productId === productId);
          return (
            line && (
              <CartLine key={productId} line={line} quantity={quantity} onChange={changeCart} />
            )
          );
        })}
      </ul>

      <form onSubmit={placeOrder} noValidate>
        <TotalsList totals={quote} />
        <p className="muted">Shipping is free from {formatPrice(FREE_SHIPPING_FROM_CENTS)}.</p>
        {FIELDS.map(({ name, label, type, autoComplete }) => {
          const message = fieldErrors[name]?.[0];
          return (
            <div key={name} className="field">
              <label htmlFor={name}>{label}</label>
              <input
                id={name}
                name={name}
                type={type}
                autoComplete={autoComplete}
                aria-invalid={message !== undefined}
                aria-describedby={`${name}-error`}
                onChange={() => setFieldErrors((errors) => ({ ...errors, [name]: undefined }))}
              />
              <p id={`${name}-error`} className="problem">
                {message}
              </p>
            </div>
          );
        })}
        {notice.length > 0 && (
          <div role="alert" className="notice">
            {notice.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}
        {error && <LoadError error={error} onRetry={reload} />}
        {!quote.canCheckout && (
          <p className="problem">Change or remove the marked prints to place the order.</p>
        )}
        <button type="submit" className="primary" disabled={outdated || !quote.canCheckout}>
          {submitting ? 'Placing the order…' : `Place order for ${formatPrice(quote.totalCents)}`}
        </button>
      </form>
    </fieldset>
  );
}

function describePriceChange(before: Quote, after: Quote): string[] {
  const changes = after.lines.flatMap((line) => {
    const old = before.lines.find(({ productId }) => productId === line.productId);
    if (!old || old.unitPriceCents === line.unitPriceCents) return [];
    return `${line.name} costs ${formatPrice(line.unitPriceCents)} now, it was ${formatPrice(old.unitPriceCents)}.`;
  });
  return [
    'The prices changed and nothing was ordered yet.',
    ...changes,
    `The new total is ${formatPrice(after.totalCents)}. Place the order again if you agree.`,
  ];
}

function describeShortages(shortages: Shortage[]): string[] {
  return [
    'The stock changed and nothing was ordered yet.',
    ...shortages.map(({ name, available }) =>
      available > 0 ? `${name}: only ${available} left.` : `${name ?? 'Unknown print'}: sold out.`,
    ),
  ];
}
