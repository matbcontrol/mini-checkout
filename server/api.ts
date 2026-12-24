import express, { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { orderRequestSchema, quoteRequestSchema } from '../shared/api';
import { ApiError, handleError } from './errors';
import { cancelOrder, createOrder, getOrder, payOrder } from './orders';
import { listProducts } from './products';
import { getQuote } from './quote';

const orderHeadersSchema = z.object({
  'idempotency-key': z.uuid('Send a UUID in the Idempotency-Key header'),
});

/** All routes under /api. Express 5 passes rejected promises to handleError. */
export function createApi(pool: Pool): Router {
  const api = Router();
  api.use(express.json());

  api.get('/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  api.get('/products', async (_req, res) => {
    res.json(await listProducts(pool));
  });

  api.post('/cart/quote', async (req, res) => {
    const { items } = quoteRequestSchema.parse(req.body);
    res.json(await getQuote(pool, items));
  });

  api.post('/orders', async (req, res) => {
    const headers = orderHeadersSchema.parse(req.headers);
    const request = orderRequestSchema.parse(req.body);
    const { created, order } = await createOrder(pool, headers['idempotency-key'], request);
    res.status(created ? 201 : 200).json(order);
  });

  // A malformed id would be a database error, and for the caller it is just an unknown order.
  api.param('id', (_req, _res, next, id) => {
    if (!z.uuid().safeParse(id).success) throw new ApiError(404, 'not_found', 'Order not found');
    next();
  });

  api.get('/orders/:id', async (req, res) => {
    res.json(await getOrder(pool, req.params.id));
  });

  api.post('/orders/:id/pay', async (req, res) => {
    res.json(await payOrder(pool, req.params.id));
  });

  api.post('/orders/:id/cancel', async (req, res) => {
    res.json(await cancelOrder(pool, req.params.id));
  });

  api.use(() => {
    throw new ApiError(404, 'not_found', 'There is no such API route');
  });
  api.use(handleError);
  return api;
}
