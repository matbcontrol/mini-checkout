import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
} from 'react';
import type { CartItem } from '../../shared/api';
import { type CartAction, cartReducer, parseCart } from './cart';

const STORAGE_KEY = 'offcut-cart';

interface Cart {
  items: CartItem[]; // Only ids and quantities. Names and prices always come from the server.
  dispatch: Dispatch<CartAction>;
}

const CartContext = createContext<Cart | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, dispatch] = useReducer(cartReducer, null, () =>
    parseCart(localStorage.getItem(STORAGE_KEY)),
  );
  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(items)), [items]);

  return <CartContext value={{ items, dispatch }}>{children}</CartContext>;
}

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart needs a CartProvider above it');
  return cart;
}
