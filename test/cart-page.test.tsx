// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Quote } from '../shared/api';
import { CartProvider } from '../web/src/CartContext';
import { CartPage } from '../web/src/pages/CartPage';

// The API is replaced here: every POST /api/orders takes the next answer from the list.
let orderAnswers: (() => Response)[];
let sentOrders: { key: string; total: number }[];

beforeEach(() => {
  sentOrders = [];
  vi.stubGlobal('localStorage', {
    getItem: () => '[{"productId":1,"quantity":1}]',
    setItem: vi.fn(),
  });
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    if (url === '/api/cart/quote') return Response.json(quoteFor(2000));
    sentOrders.push({
      key: new Headers(options.headers).get('Idempotency-Key')!,
      total: JSON.parse(String(options.body)).expectedTotalCents,
    });
    return orderAnswers.shift()!();
  });
});
afterEach(cleanup);

function quoteFor(priceCents: number): Quote {
  const amounts = { unitPriceCents: priceCents, lineTotalCents: priceCents };
  return {
    lines: [
      {
        productId: 1,
        name: 'Swell',
        image: null,
        quantity: 1,
        stock: 5,
        problem: null,
        ...amounts,
      },
    ],
    subtotalCents: priceCents,
    shippingCents: 600,
    totalCents: priceCents + 600,
    canCheckout: true,
  };
}

async function openCartAndFillForm() {
  render(
    <MemoryRouter initialEntries={['/cart']}>
      <CartProvider>
        <Routes>
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders/:id" element={<p>Order page</p>} />
        </Routes>
      </CartProvider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Name'), 'Ada Lovelace');
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Delivery address'), '12 Main Street');
  return user;
}

const created = () => Response.json({ id: 'new-order' }, { status: 201 });

test('shows a changed price and orders only after the customer confirms the new total', async () => {
  const error = {
    code: 'price_changed',
    message: 'The prices have changed',
    quote: quoteFor(2500),
  };
  orderAnswers = [() => Response.json({ error }, { status: 409 }), created];
  const user = await openCartAndFillForm();

  await user.click(screen.getByRole('button', { name: 'Place order for $26.00' }));

  const notice = await screen.findByRole('alert');
  expect(notice.textContent).toContain('Swell costs $25.00 now, it was $20.00.');
  expect(notice.textContent).toContain('The new total is $31.00.');
  expect(sentOrders).toHaveLength(1);

  await user.click(screen.getByRole('button', { name: 'Place order for $31.00' }));

  await screen.findByText('Order page');
  expect(sentOrders.map(({ total }) => total)).toEqual([2600, 3100]);
  expect(sentOrders[0]!.key).not.toBe(sentOrders[1]!.key);
  expect(localStorage.setItem).toHaveBeenLastCalledWith('offcut-cart', '[]');
});

test('repeats an order with the same key after a network failure', async () => {
  const failToConnect = () => {
    throw new TypeError('Failed to fetch');
  };
  orderAnswers = [failToConnect, created];
  const user = await openCartAndFillForm();
  const button = screen.getByRole('button', { name: 'Place order for $26.00' });

  await user.click(button);
  await screen.findByText(/The shop does not answer/);
  await user.click(button);

  await screen.findByText('Order page');
  expect(sentOrders).toHaveLength(2);
  expect(sentOrders[0]!.key).toBe(sentOrders[1]!.key);
});

test('marks an empty field until the customer types something there', async () => {
  const user = await openCartAndFillForm();
  const name = screen.getByLabelText('Name');
  await user.clear(name);

  await user.click(screen.getByRole('button', { name: 'Place order for $26.00' }));
  expect(screen.queryByText('Enter your name')).not.toBeNull();
  expect(sentOrders).toHaveLength(0);

  await user.type(name, 'A');
  expect(screen.queryByText('Enter your name')).toBeNull();
});
