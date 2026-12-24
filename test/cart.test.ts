import { expect, test } from 'vitest';
import { cartReducer, parseCart } from '../web/src/cart';

test('adds a print and then raises its quantity', () => {
  const once = cartReducer([], { type: 'add', productId: 7, stock: 5 });
  expect(once).toEqual([{ productId: 7, quantity: 1 }]);
  const twice = cartReducer(once, { type: 'add', productId: 7, stock: 5 });
  expect(twice).toEqual([{ productId: 7, quantity: 2 }]);
});

test('never goes above the stock', () => {
  const items = [{ productId: 7, quantity: 2 }];
  expect(cartReducer(items, { type: 'add', productId: 7, stock: 2 })).toEqual(items);
  expect(cartReducer(items, { type: 'set', productId: 7, quantity: 9, stock: 2 })).toEqual(items);
  expect(cartReducer([], { type: 'add', productId: 7, stock: 0 })).toEqual([]);
});

test('changes and removes one line and leaves the others alone', () => {
  const items = [
    { productId: 1, quantity: 3 },
    { productId: 2, quantity: 1 },
  ];
  expect(cartReducer(items, { type: 'set', productId: 1, quantity: 2, stock: 9 })).toEqual([
    { productId: 1, quantity: 2 },
    { productId: 2, quantity: 1 },
  ]);
  expect(cartReducer(items, { type: 'set', productId: 1, quantity: 0, stock: 9 })).toEqual([
    { productId: 2, quantity: 1 },
  ]);
  expect(cartReducer(items, { type: 'remove', productId: 2 })).toEqual([
    { productId: 1, quantity: 3 },
  ]);
  expect(cartReducer(items, { type: 'clear' })).toEqual([]);
});

test('reads a saved cart and starts empty when it is missing, broken or in another format', () => {
  expect(parseCart('[{"productId":7,"quantity":2}]')).toEqual([{ productId: 7, quantity: 2 }]);
  for (const saved of [
    null,
    '',
    '{"productId',
    '{}',
    '[{"id":7}]',
    '[{"productId":7,"quantity":-1}]',
  ]) {
    expect(parseCart(saved)).toEqual([]);
  }
});
