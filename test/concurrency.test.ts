import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { openShop } from './shop';

let shop: Awaited<ReturnType<typeof openShop>>;
beforeAll(async () => {
  shop = await openShop();
});
afterAll(() => shop.close());

test('20 customers at once buy exactly the 5 prints in stock', async () => {
  const print = await shop.addProduct(1000, 5);

  const responses = await Promise.all(
    Array.from({ length: 20 }, () => shop.placeOrder([{ productId: print, quantity: 1 }], 1600)),
  );

  const outcomes = responses.map(({ status, body }) => body.error?.code ?? status).sort();
  expect(outcomes).toEqual([...Array(5).fill(201), ...Array(15).fill('insufficient_stock')]);
  expect(await shop.countOrders(print)).toBe(5);
  expect(await shop.getStock(print)).toBe(0);
});

test('orders with the same prints in opposite order do not deadlock', async () => {
  const first = await shop.addProduct(1000, 100);
  const second = await shop.addProduct(1000, 100);
  const items = [
    { productId: first, quantity: 1 },
    { productId: second, quantity: 1 },
  ];

  const responses = await Promise.all(
    Array.from({ length: 20 }, (_, i) => shop.placeOrder(i % 2 ? items : items.toReversed(), 2600)),
  );

  expect(responses.map(({ status }) => status)).toEqual(Array(20).fill(201));
  expect([await shop.getStock(first), await shop.getStock(second)]).toEqual([80, 80]);
});

test('a double click on the last print gives one order and two equal answers', async () => {
  const print = await shop.addProduct(1000, 1);
  const items = [{ productId: print, quantity: 1 }];
  const key = randomUUID();

  const [a, b] = await Promise.all([
    shop.placeOrder(items, 1600, key),
    shop.placeOrder(items, 1600, key),
  ]);

  expect([a.status, b.status].sort()).toEqual([200, 201]);
  expect(a.body).toEqual(b.body);
  expect(await shop.countOrders(print)).toBe(1);
});

test('one key with two different carts at once also gives one order', async () => {
  const first = await shop.addProduct(1000, 5);
  const second = await shop.addProduct(1000, 5);
  const key = randomUUID();

  const [a, b] = await Promise.all([
    shop.placeOrder([{ productId: first, quantity: 1 }], 1600, key),
    shop.placeOrder([{ productId: second, quantity: 1 }], 1600, key),
  ]);

  expect([a.status, b.status].sort()).toEqual([200, 201]);
  expect(a.body).toEqual(b.body);
});

test('two cancellations at once return the stock once', async () => {
  const print = await shop.addProduct(1000, 5);
  const { body: order } = await shop.placeOrder([{ productId: print, quantity: 2 }], 2600);
  const cancel = () => shop.api.post(`/api/orders/${order.id}/cancel`);

  const responses = await Promise.all([cancel(), cancel()]);

  expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(await shop.getStock(print)).toBe(5);
});
