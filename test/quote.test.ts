import { afterAll, beforeAll, expect, test } from 'vitest';
import { openShop } from './shop';

let shop: Awaited<ReturnType<typeof openShop>>;
beforeAll(async () => {
  shop = await openShop();
});
afterAll(() => shop.close());

test('prices a cart from the database and adds up repeated lines', async () => {
  const print = await shop.addProduct(2500, 10);
  const items = [
    { productId: print, quantity: 1 },
    { productId: print, quantity: 2 },
  ];

  const { body } = await shop.api.post('/api/cart/quote').send({ items }).expect(200);

  expect(body).toMatchObject({
    lines: [
      {
        productId: print,
        name: 'Test print',
        quantity: 3,
        unitPriceCents: 2500,
        lineTotalCents: 7500,
        stock: 10,
        problem: null,
      },
    ],
    subtotalCents: 7500,
    shippingCents: 600,
    totalCents: 8100,
    canCheckout: true,
  });
});

test('flags lines that cannot be bought', async () => {
  const scarce = await shop.addProduct(1000, 1);
  const soldOut = await shop.addProduct(1000, 0);
  const items = [
    { productId: scarce, quantity: 2 },
    { productId: soldOut, quantity: 1 },
    { productId: 999_999, quantity: 1 },
  ];

  const { body } = await shop.api.post('/api/cart/quote').send({ items }).expect(200);

  const problems = body.lines.map((line: { problem: string }) => line.problem);
  expect(problems).toEqual(['not_enough', 'sold_out', 'gone']);
  expect(body.canCheckout).toBe(false);
});

test('lists the products', async () => {
  const print = await shop.addProduct(4200, 7);
  const { body } = await shop.api.get('/api/products').expect(200);
  expect(body).toContainEqual(expect.objectContaining({ id: print, priceCents: 4200, stock: 7 }));
});
