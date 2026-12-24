import { z } from 'zod';

// Requests. The server checks every body with these schemas. The web app reuses them
// for the checkout form and for the cart it finds in localStorage.

const cartItemSchema = z.object({
  productId: z.int32().positive(),
  quantity: z.int32().positive().max(999),
});

export const cartItemsSchema = z.array(cartItemSchema).min(1, 'The cart is empty').max(100);

export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100),
  email: z.string().trim().pipe(z.email('Enter a valid email address').max(254)),
  address: z.string().trim().min(1, 'Enter a delivery address').max(500),
});

export const quoteRequestSchema = z.object({ items: cartItemsSchema });

export const orderRequestSchema = z.object({
  customer: customerSchema,
  items: cartItemsSchema,
  expectedTotalCents: z.int32().positive(),
});

export type CartItem = z.infer<typeof cartItemSchema>;
export type OrderRequest = z.infer<typeof orderRequestSchema>;

// Responses. All amounts are integer cents.

export interface Product {
  id: number;
  name: string;
  description: string;
  image: string;
  priceCents: number;
  stock: number;
}

export interface Totals {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface QuoteLine {
  productId: number;
  name: string | null; // null when the product no longer exists
  image: string | null;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  stock: number;
  problem: 'gone' | 'sold_out' | 'not_enough' | null;
}

export interface Quote extends Totals {
  lines: QuoteLine[];
  canCheckout: boolean;
}

export type OrderStatus = 'pending' | 'paid' | 'cancelled';

export interface OrderItem {
  productId: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface Order extends Totals {
  id: string;
  number: number;
  status: OrderStatus;
  customer: z.infer<typeof customerSchema>;
  items: OrderItem[];
}

export interface Shortage {
  productId: number;
  name: string | null;
  requested: number;
  available: number;
}

/** What an error answer can carry besides its code and message. */
export interface ErrorDetails {
  fields?: Record<string, string>; // with the code "validation"
  quote?: Quote; // price_changed
  shortages?: Shortage[]; // insufficient_stock
  status?: OrderStatus; // invalid_status
}

export interface ErrorBody {
  error: { code: string; message: string } & ErrorDetails;
}
