import pg from 'pg';

/** A pool or one of its clients: queries that work inside and outside a transaction. */
export type Db = pg.Pool | pg.PoolClient;

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString });
  // A lost connection emits "error" on the pool when it was idle and on the client when it was
  // in use. Without listeners Node would stop the whole process. The running query rejects anyway.
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  pool.on('connect', (client) => client.on('error', () => {}));
  return pool;
}

/**
 * Commits when `work` succeeds and rolls back when it throws. READ COMMITTED matters here:
 * a transaction that waited for a lock has to see what the other one committed.
 */
export async function withTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    // If the connection is gone, the rollback fails too. The first error is the one to report.
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
