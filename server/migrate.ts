import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { withTransaction } from './db';

// The same relative path works for this file and for the bundle in dist/server.js.
const MIGRATIONS_DIR = path.join(import.meta.dirname, '../migrations');
const LOCK_ID = 1001; // Any number, as long as every instance uses the same one.

/** Applies the new files from migrations/ in name order and returns their names. */
export async function migrate(pool: Pool): Promise<string[]> {
  const lock = await pool.connect();
  try {
    // When two instances start together, the second waits here and then finds nothing to do.
    await lock.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await lock.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const { rows } = await lock.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));
    const files = (await readdir(MIGRATIONS_DIR)).filter((name) => name.endsWith('.sql')).sort();
    const pending = files.filter((name) => !applied.has(name));

    for (const name of pending) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, name), 'utf8');
      await withTransaction(pool, async (client) => {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      });
    }
    return pending;
  } finally {
    lock.release(true); // Closes the connection, and that releases the lock.
  }
}
