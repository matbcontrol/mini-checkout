import type { Product } from '../shared/api';
import type { Db } from './db';

export const PRODUCT_COLUMNS = 'id, name, description, image, price_cents AS "priceCents", stock';

export async function listProducts(db: Db): Promise<Product[]> {
  const { rows } = await db.query<Product>(`SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY id`);
  return rows;
}
