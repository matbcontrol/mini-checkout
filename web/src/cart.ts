import { type CartItem, cartItemsSchema } from '../../shared/api';

export type CartAction =
  | { type: 'add'; productId: number; stock: number }
  | { type: 'set'; productId: number; quantity: number; stock: number }
  | { type: 'remove'; productId: number }
  | { type: 'clear' };

/** Keeps quantities within the stock the customer sees. The server has the final word. */
export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'add': {
      const quantity = getQuantity(items, action.productId) + 1;
      return withQuantity(items, action.productId, Math.min(quantity, action.stock));
    }
    case 'set':
      return withQuantity(items, action.productId, Math.min(action.quantity, action.stock));
    case 'remove':
      return withQuantity(items, action.productId, 0);
    case 'clear':
      return [];
  }
}

export function getQuantity(items: CartItem[], productId: number): number {
  return items.find((item) => item.productId === productId)?.quantity ?? 0;
}

function withQuantity(items: CartItem[], productId: number, quantity: number): CartItem[] {
  if (quantity < 1) return items.filter((item) => item.productId !== productId);
  if (getQuantity(items, productId) === 0) return [...items, { productId, quantity }];
  return items.map((item) => (item.productId === productId ? { productId, quantity } : item));
}

/** Reads the saved cart. Nothing saved, broken JSON or an old format all give an empty cart. */
export function parseCart(saved: string | null): CartItem[] {
  try {
    return cartItemsSchema.parse(JSON.parse(saved ?? ''));
  } catch {
    return [];
  }
}
