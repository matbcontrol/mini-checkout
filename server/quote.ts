import type { CartItem, Product, Quote, QuoteLine } from '../shared/api';
import { calculateTotals } from '../shared/pricing';
import type { Db } from './db';
import { PRODUCT_COLUMNS } from './products';

/** Prices a cart for display. Locks nothing, so the answer can be old by the time of the order. */
export async function getQuote(db: Db, cart: CartItem[]): Promise<Quote> {
  const items = mergeItems(cart);
  const { rows: products } = await db.query<Product>(
    `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = ANY($1)`,
    [items.map((item) => item.productId)],
  );
  return buildQuote(items, products);
}

/** Adds up the quantities of lines with the same product. */
export function mergeItems(items: CartItem[]): CartItem[] {
  const quantities = new Map<number, number>();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
}

/** The only place that puts prices on a cart, for the quote and for the order. */
export function buildQuote(items: CartItem[], products: Product[]): Quote {
  const lines = items.map(({ productId, quantity }): QuoteLine => {
    const product = products.find(({ id }) => id === productId);
    const unitPriceCents = product?.priceCents ?? 0;
    return {
      productId,
      name: product?.name ?? null,
      image: product?.image ?? null,
      quantity,
      unitPriceCents,
      lineTotalCents: unitPriceCents * quantity,
      stock: product?.stock ?? 0,
      problem: findProblem(product, quantity),
    };
  });
  return {
    lines,
    ...calculateTotals(lines),
    canCheckout: lines.every((line) => line.problem === null),
  };
}

function findProblem(product: Product | undefined, quantity: number): QuoteLine['problem'] {
  if (!product) return 'gone';
  if (product.stock === 0) return 'sold_out';
  if (product.stock < quantity) return 'not_enough';
  return null;
}
