import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { createApi } from '../server/api';
import { createPool } from '../server/db';
import { migrate } from '../server/migrate';
import type { CartItem } from '../shared/api';

export const customer = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  address: '12 Main Street',
};

/** An empty database with its own name, so test files can run at the same time. */
export async function createDatabase() {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const url = new URL(process.env.DATABASE_URL!);
  const admin = createPool(url.href);
  await admin.query(`CREATE DATABASE ${name}`);
  url.pathname = name;
  const pool = createPool(url.href);

  const drop = async () => {
    await pool.end();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  };
  return { pool, drop };
}

/** The real API on top of a fresh database, plus shortcuts for the usual steps of a test. */
export async function openShop() {
  const { pool, drop } = await createDatabase();
  await migrate(pool);
  const api = request(express().use('/api', createApi(pool)));

  return {
    pool,
    api,
    close: drop,

    async addProduct(priceCents: number, stock: number): Promise<number> {
      const { rows } = await pool.query(
        `INSERT INTO products (slug, name, description, image, price_cents, stock)
         VALUES ($1, 'Test print', '', '', $2, $3) RETURNING id`,
        [randomUUID(), priceCents, stock],
      );
      return rows[0].id;
    },

    async getStock(productId: number): Promise<number> {
      const { rows } = await pool.query('SELECT stock FROM products WHERE id = $1', [productId]);
      return rows[0].stock;
    },

    async countOrders(productId: number): Promise<number> {
      const { rows } = await pool.query(
        'SELECT count(*)::int AS count FROM order_items WHERE product_id = $1',
        [productId],
      );
      return rows[0].count;
    },

    placeOrder(items: CartItem[], expectedTotalCents: number, key: string = randomUUID()) {
      return api
        .post('/api/orders')
        .set('Idempotency-Key', key)
        .send({ customer, items, expectedTotalCents });
    },
  };
}
