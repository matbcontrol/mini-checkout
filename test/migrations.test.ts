import { afterAll, beforeAll, expect, test } from 'vitest';
import { migrate } from '../server/migrate';
import { seed } from '../server/seed';
import { createDatabase } from './shop';

let database: Awaited<ReturnType<typeof createDatabase>>;
beforeAll(async () => {
  database = await createDatabase();
});
afterAll(() => database.drop());

test('two instances that start together apply every migration once', async () => {
  const results = await Promise.all([migrate(database.pool), migrate(database.pool)]);
  expect(results.flat()).toEqual(['001_products.sql', '002_orders.sql']);
});

test('a later run has nothing to do', async () => {
  expect(await migrate(database.pool)).toEqual([]);
});

test('seeding again adds nothing and does not refill the stock', async () => {
  await seed(database.pool);
  await database.pool.query('UPDATE products SET stock = 0');
  await seed(database.pool);
  const { rows } = await database.pool.query('SELECT count(*)::int, sum(stock)::int FROM products');
  expect(rows).toEqual([{ count: 12, sum: 0 }]);
});
