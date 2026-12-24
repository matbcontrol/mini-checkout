import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { withTransaction } from '../server/db';
import { customer, openShop } from './shop';

let shop: Awaited<ReturnType<typeof openShop>>;
beforeAll(async () => {
  shop = await openShop();
});
afterAll(() => shop.close());

test('stores the order with its items and takes the stock', async () => {
  const first = await shop.addProduct(2000, 10);
  const second = await shop.addProduct(1500, 10);
  const items = [
    { productId: first, quantity: 2 },
    { productId: second, quantity: 1 },
  ];

  const { body: order } = await shop.placeOrder(items, 6100).expect(201);

  expect(order).toMatchObject({
    status: 'pending',
    customer,
    subtotalCents: 5500,
    shippingCents: 600,
    totalCents: 6100,
    items: [
      { productId: first, quantity: 2, unitPriceCents: 2000, lineTotalCents: 4000 },
      { productId: second, quantity: 1, unitPriceCents: 1500, lineTotalCents: 1500 },
    ],
  });
  const stored = await shop.api.get(`/api/orders/${order.id}`).expect(200);
  expect(stored.body).toEqual(order);
  expect([await shop.getStock(first), await shop.getStock(second)]).toEqual([8, 9]);
});

test('keeps the name and price of the moment when the product changes later', async () => {
  const print = await shop.addProduct(2000, 5);
  const { body: order } = await shop.placeOrder([{ productId: print, quantity: 1 }], 2600);

  await shop.pool.query(`UPDATE products SET name = 'New name', price_cents = 9900 WHERE id = $1`, [
    print,
  ]);

  const { body } = await shop.api.get(`/api/orders/${order.id}`);
  expect(body.items).toMatchObject([{ name: 'Test print', unitPriceCents: 2000 }]);
  expect(body.totalCents).toBe(2600);
});

test('ignores prices sent by the client', async () => {
  const print = await shop.addProduct(2000, 5);
  const request = {
    customer,
    items: [{ productId: print, quantity: 1, unitPriceCents: 1, lineTotalCents: 1 }],
    subtotalCents: 1,
    totalCents: 1,
    expectedTotalCents: 2600,
  };

  const { body } = await shop.api
    .post('/api/orders')
    .set('Idempotency-Key', randomUUID())
    .send(request)
    .expect(201);

  expect(body).toMatchObject({ totalCents: 2600, items: [{ unitPriceCents: 2000 }] });
});

test('refuses a total that is not the current one and sends a fresh quote', async () => {
  const print = await shop.addProduct(2000, 5);

  const { body } = await shop.placeOrder([{ productId: print, quantity: 1 }], 1).expect(409);

  expect(body.error).toMatchObject({ code: 'price_changed', quote: { totalCents: 2600 } });
  expect(await shop.countOrders(print)).toBe(0);
  expect(await shop.getStock(print)).toBe(5);
});

test('stores nothing when only the second line is short', async () => {
  const plenty = await shop.addProduct(1000, 10);
  const scarce = await shop.addProduct(1000, 1);
  const items = [
    { productId: plenty, quantity: 1 },
    { productId: scarce, quantity: 2 },
  ];

  const { body } = await shop.placeOrder(items, 3600).expect(409);

  expect(body.error).toMatchObject({
    code: 'insufficient_stock',
    shortages: [{ productId: scarce, requested: 2, available: 1 }],
  });
  expect(await shop.countOrders(plenty)).toBe(0);
  expect([await shop.getStock(plenty), await shop.getStock(scarce)]).toEqual([10, 1]);
});

test('counts repeated lines of one product together', async () => {
  const print = await shop.addProduct(1000, 3);
  const line = { productId: print, quantity: 2 };
  await shop.placeOrder([line, line], 4600).expect(409);
  expect(await shop.getStock(print)).toBe(3);
});

test('undoes earlier writes when a later step of the transaction fails', async () => {
  const print = await shop.addProduct(1000, 5);
  const failing = withTransaction(shop.pool, async (client) => {
    await client.query('UPDATE products SET stock = 0 WHERE id = $1', [print]);
    throw new Error('something broke');
  });
  await expect(failing).rejects.toThrow('something broke');
  expect(await shop.getStock(print)).toBe(5);
});

test('answers a repeated key with the first order', async () => {
  const print = await shop.addProduct(1000, 5);
  const items = [{ productId: print, quantity: 1 }];
  const key = randomUUID();

  const first = await shop.placeOrder(items, 1600, key).expect(201);
  const second = await shop.placeOrder(items, 1600, key).expect(200);

  expect(second.body).toEqual(first.body);
  expect(await shop.getStock(print)).toBe(4);
});

test('a paid order cannot be paid again or cancelled', async () => {
  const print = await shop.addProduct(1000, 5);
  const { body: order } = await shop.placeOrder([{ productId: print, quantity: 1 }], 1600);

  const paid = await shop.api.post(`/api/orders/${order.id}/pay`).expect(200);
  expect(paid.body).toEqual({ ...order, status: 'paid' });

  for (const action of ['pay', 'cancel']) {
    const { body } = await shop.api.post(`/api/orders/${order.id}/${action}`).expect(409);
    expect(body.error).toMatchObject({ code: 'invalid_status', status: 'paid' });
  }
  expect(await shop.getStock(print)).toBe(4);
});

test('cancelling returns the stock once', async () => {
  const print = await shop.addProduct(1000, 5);
  const { body: order } = await shop.placeOrder([{ productId: print, quantity: 3 }], 3600);
  expect(await shop.getStock(print)).toBe(2);

  const cancelled = await shop.api.post(`/api/orders/${order.id}/cancel`).expect(200);
  expect(cancelled.body.status).toBe('cancelled');
  await shop.api.post(`/api/orders/${order.id}/cancel`).expect(409);
  expect(await shop.getStock(print)).toBe(5);
});

test('explains which fields are not valid', async () => {
  const { body } = await shop.api
    .post('/api/orders')
    .set('Idempotency-Key', randomUUID())
    .send({
      customer: { name: ' ', email: 'ada', address: 'x' },
      items: [{ productId: 1, quantity: 0 }],
      expectedTotalCents: 1.5,
    })
    .expect(400);

  expect(body.error.code).toBe('validation');
  expect(Object.keys(body.error.fields)).toEqual([
    'customer.name',
    'customer.email',
    'items.0.quantity',
    'expectedTotalCents',
  ]);
});

test('answers every bad request with the same JSON shape', async () => {
  const { api } = shop;
  const cases = [
    { response: api.post('/api/orders').send({}), status: 400, code: 'validation' }, // no key
    { response: api.post('/api/cart/quote').send({ items: [] }), status: 400, code: 'validation' },
    {
      response: api.post('/api/cart/quote').type('json').send('{"items":'),
      status: 400,
      code: 'bad_request',
    },
    { response: api.get(`/api/orders/${randomUUID()}`), status: 404, code: 'not_found' },
    { response: api.get('/api/orders/1'), status: 404, code: 'not_found' },
    { response: api.get('/api/nothing'), status: 404, code: 'not_found' },
  ];
  for (const { response, status, code } of cases) {
    const { body } = await response.expect(status);
    expect(body.error).toMatchObject({ code, message: expect.any(String) });
  }
});
