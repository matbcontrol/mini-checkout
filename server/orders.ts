import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Order, OrderItem, OrderRequest, OrderStatus, Product } from '../shared/api';
import { type Db, withTransaction } from './db';
import { ApiError } from './errors';
import { PRODUCT_COLUMNS } from './products';
import { buildQuote, mergeItems } from './quote';

export async function createOrder(pool: Pool, idempotencyKey: string, request: OrderRequest) {
  const items = mergeItems(request.items);

  return withTransaction(pool, async (client) => {
    // Requests with the same key run one after another: the second one waits here
    // until the first is done and then finds its order.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotencyKey]);
    const repeated = await client.query<{ id: string }>(
      'SELECT id FROM orders WHERE idempotency_key = $1',
      [idempotencyKey],
    );
    if (repeated.rows[0]) {
      return { created: false, order: await getOrder(client, repeated.rows[0].id) };
    }

    // Lock the products until the end of the transaction. Everybody locks them in id order,
    // so two orders with the same products can wait for each other but never deadlock.
    const { rows: products } = await client.query<Product>(
      `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = ANY($1) ORDER BY id FOR UPDATE`,
      [items.map((item) => item.productId)],
    );

    const quote = buildQuote(items, products);
    if (!quote.canCheckout) {
      const shortages = quote.lines
        .filter((line) => line.problem)
        .map(({ productId, name, quantity, stock }) => ({
          productId,
          name,
          requested: quantity,
          available: stock,
        }));
      throw new ApiError(409, 'insufficient_stock', 'Not enough in stock', { shortages });
    }
    if (quote.totalCents !== request.expectedTotalCents) {
      throw new ApiError(409, 'price_changed', 'The prices have changed', { quote });
    }

    const id = randomUUID();
    const { name, email, address } = request.customer;
    await client.query(
      `INSERT INTO orders (id, idempotency_key, customer_name, customer_email, customer_address,
                           subtotal_cents, shipping_cents, total_cents)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        idempotencyKey,
        name,
        email,
        address,
        quote.subtotalCents,
        quote.shippingCents,
        quote.totalCents,
      ],
    );
    for (const line of quote.lines) {
      await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [
        line.quantity,
        line.productId,
      ]);
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price_cents, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, line.productId, line.name, line.unitPriceCents, line.quantity],
      );
    }
    return { created: true, order: await getOrder(client, id) };
  });
}

export async function getOrder(db: Db, id: string): Promise<Order> {
  const orders = await db.query<Omit<Order, 'items'>>(
    `SELECT id, number, status,
            json_build_object('name', customer_name, 'email', customer_email,
                              'address', customer_address) AS customer,
            subtotal_cents AS "subtotalCents", shipping_cents AS "shippingCents",
            total_cents AS "totalCents"
     FROM orders WHERE id = $1`,
    [id],
  );
  const order = orders.rows[0];
  if (!order) throw new ApiError(404, 'not_found', 'Order not found');

  const { rows: items } = await db.query<OrderItem>(
    `SELECT product_id AS "productId", product_name AS name, quantity,
            unit_price_cents AS "unitPriceCents", unit_price_cents * quantity AS "lineTotalCents"
     FROM order_items WHERE order_id = $1 ORDER BY product_id`,
    [id],
  );
  return { ...order, items };
}

export async function payOrder(pool: Pool, id: string): Promise<Order> {
  return withTransaction(pool, async (client) => {
    await changePendingOrder(client, id, 'paid');
    return getOrder(client, id);
  });
}

export async function cancelOrder(pool: Pool, id: string): Promise<Order> {
  return withTransaction(pool, async (client) => {
    await changePendingOrder(client, id, 'cancelled');
    const order = await getOrder(client, id);
    // The items come sorted by product id, the same lock order as in createOrder.
    for (const { productId, quantity } of order.items) {
      await client.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [
        quantity,
        productId,
      ]);
    }
    return order;
  });
}

/** Only a pending order can change. The row lock makes a second click wait and then fail here. */
async function changePendingOrder(client: PoolClient, id: string, status: OrderStatus) {
  const { rows } = await client.query<{ status: OrderStatus }>(
    'SELECT status FROM orders WHERE id = $1 FOR UPDATE',
    [id],
  );
  const current = rows[0]?.status;
  if (!current) throw new ApiError(404, 'not_found', 'Order not found');
  if (current !== 'pending') {
    throw new ApiError(409, 'invalid_status', `This order is already ${current}`, {
      status: current,
    });
  }
  await client.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [
    status,
    id,
  ]);
}
